import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import { db } from '@/server/db';

interface GmailImapConfig {
  email: string;
  appPassword: string;
}

interface EmailData {
  messageId: string;
  subject: string;
  from: { name?: string; address: string };
  to: { name?: string; address: string }[];
  cc?: { name?: string; address: string }[];
  bcc?: { name?: string; address: string }[];
  date: Date;
  body?: string;
  bodySnippet?: string;
  hasAttachments: boolean;
  folder: 'INBOX' | 'SENT' | 'DRAFTS';
}

export class GmailImapService {
  private config: GmailImapConfig;
  private imap: Imap;

  constructor(config: GmailImapConfig) {
    this.config = config;
    this.imap = new Imap({
      user: config.email,
      password: config.appPassword,
      host: 'imap.gmail.com',
      port: 993,
      tls: true,
      tlsOptions: {
        rejectUnauthorized: false
      }
    });
  }

  private connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('IMAP connection timeout after 30 seconds'));
      }, 30000);

      this.imap.once('ready', () => {
        clearTimeout(timeout);
        console.log('IMAP connection ready');
        resolve();
      });
      
      this.imap.once('error', (err: Error) => {
        clearTimeout(timeout);
        console.error('IMAP connection error:', err);
        reject(err);
      });
      
      console.log('Connecting to Gmail IMAP...');
      this.imap.connect();
    });
  }

  private disconnect(): void {
    this.imap.end();
  }

  private openBox(boxName: string): Promise<Imap.Box> {
    return new Promise((resolve, reject) => {
      this.imap.openBox(boxName, true, (err: Error | null, box?: Imap.Box) => {
        if (err) reject(err);
        else if (box) resolve(box);
        else reject(new Error('Failed to open box'));
      });
    });
  }

  private fetchEmails(folder: string, limit: number = 50): Promise<EmailData[]> {
    return new Promise((resolve, reject) => {
      console.log(`Opening folder: ${folder}`);
      this.openBox(folder).then((box) => {
        console.log(`Folder ${folder} opened. Total messages: ${box.messages.total}`);
        
        if (box.messages.total === 0) {
          console.log('No messages in folder');
          resolve([]);
          return;
        }

        // Use search to get recent messages
        this.imap.search(['ALL'], (err: Error | null, results?: number[]) => {
          if (err) {
            reject(err);
            return;
          }

          if (!results || results.length === 0) {
            console.log('No messages found in search');
            resolve([]);
            return;
          }

          // Get the most recent messages (reverse order and take limit)
          const recentMessageIds = results.slice(-limit).reverse();
          console.log(`Found ${results.length} total messages, fetching ${recentMessageIds.length} most recent`);

          const emails: EmailData[] = [];
          let messageCount = 0;
          let processedCount = 0;

          const fetch = this.imap.fetch(recentMessageIds, {
            bodies: '',
            struct: true
          });

          fetch.on('message', (msg) => {
            messageCount++;
            let buffer = '';
            
            msg.on('body', (stream) => {
              stream.on('data', (chunk) => {
                buffer += chunk.toString('utf8');
              });
            });

            msg.once('end', async () => {
              try {
                if (buffer.trim()) {
                  const parsed = await simpleParser(buffer);
                  console.log('Parsed email object from mailparser:', {
                    messageId: parsed.messageId,
                    subject: parsed.subject,
                    from: parsed.from,
                    to: parsed.to,
                    date: parsed.date
                  });
                  
                  // If mailparser didn't extract from address, try manual extraction
                  if (!parsed.from || (Array.isArray(parsed.from) && parsed.from.length === 0)) {
                    console.log('Mailparser failed to extract from address, trying manual extraction...');
                    const fromMatch = buffer.match(/^From:\s*(.+)$/m);
                    if (fromMatch && fromMatch[1]) {
                      console.log('Found From header manually:', fromMatch[1]);
                      // Try to parse "Name <email@domain.com>" format
                      const emailMatch = fromMatch[1].match(/<([^>]+)>/);
                      if (emailMatch) {
                        parsed.from = {
                          name: fromMatch[1].replace(/<[^>]+>/, '').trim().replace(/^"(.*)"$/, '$1'),
                          address: emailMatch[1]
                        } as any;
                      } else if (fromMatch[1].includes('@')) {
                        parsed.from = {
                          name: '',
                          address: fromMatch[1].trim()
                        } as any;
                      }
                      console.log('Manually parsed from:', parsed.from);
                    }
                  }
                  
                  try {
                    const emailData = this.parseEmail(parsed, folder as any);
                    if (emailData.from.address && emailData.from.address.includes('@')) {
                      emails.push(emailData);
                      console.log(`Final parsed email: ${emailData.subject} from "${emailData.from.address}" (${emailData.date})`);
                    } else {
                      console.log(`Skipping email with invalid from address: ${emailData.subject}`);
                    }
                  } catch (parseError) {
                    console.error('Error in parseEmail function:', parseError);
                    console.log('Skipping this email due to parsing error');
                  }
                }
              } catch (error) {
                console.error('Error parsing email:', error);
              }
              
              processedCount++;
              if (processedCount === messageCount) {
                // Sort emails by date (most recent first)
                emails.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                console.log(`Finished processing ${processedCount} messages, got ${emails.length} valid emails`);
                resolve(emails);
              }
            });
          });

          fetch.once('error', (err) => {
            console.error('Fetch error:', err);
            reject(err);
          });
          
          fetch.once('end', () => {
            console.log('Fetch ended');
            // If no messages were processed, resolve with empty array
            if (messageCount === 0) {
              resolve(emails);
            }
          });
        });
      }).catch((err) => {
        console.error('Error opening box:', err);
        reject(err);
      });
    });
  }

  private parseEmail(parsed: ParsedMail, folder: 'INBOX' | 'SENT' | 'DRAFTS'): EmailData {
    const extractAddress = (addr: any): { name: string; address: string } => {
      if (!addr) return { name: '', address: '' };
      
      // Handle different address formats from mailparser
      let name = '';
      let address = '';
      
      if (typeof addr === 'string') {
        // Handle plain string addresses
        if (addr.includes('@')) {
          address = addr.trim();
        }
      } else if (addr.address) {
        // Standard mailparser format
        address = addr.address;
        name = addr.name || '';
      } else if (addr.value) {
        // Alternative format
        address = addr.value;
        name = addr.text || addr.name || '';
      }
      
      // Clean up name by removing quotes and extra whitespace
      name = (name || '').replace(/^"(.*)"$/, '$1').trim();
      address = (address || '').trim();
      
      return { name, address };
    };

    const getAddresses = (addresses: any): { name: string; address: string }[] => {
      if (!addresses) return [];
      if (Array.isArray(addresses)) {
        return addresses.map(extractAddress);
      }
      return [extractAddress(addresses)];
    };

    const bodyText = parsed.text || '';
    const bodySnippet = bodyText.substring(0, 200).replace(/\n/g, ' ').trim();

    // Extract from address
    let fromData = { name: '', address: '' };
    if (parsed.from) {
      if (Array.isArray(parsed.from)) {
        fromData = extractAddress(parsed.from[0]);
      } else {
        fromData = extractAddress(parsed.from);
      }
    }

    return {
      messageId: parsed.messageId || `${Date.now()}-${Math.random()}`,
      subject: parsed.subject || '(No Subject)',
      from: fromData,
      to: getAddresses(parsed.to),
      cc: getAddresses(parsed.cc),
      bcc: getAddresses(parsed.bcc),
      date: parsed.date || new Date(),
      body: parsed.html || parsed.text || '',
      bodySnippet,
      hasAttachments: (parsed.attachments?.length || 0) > 0,
      folder
    };
  }

  async syncEmails(accountId: string): Promise<{ success: boolean; count: number }> {
    try {
      console.log('Starting Gmail IMAP sync for account:', accountId);
      console.log('Gmail config:', { email: this.config.email, hasPassword: !!this.config.appPassword });
      
      await this.connect();
      console.log('Connected to Gmail IMAP successfully');

      // Fetch recent emails from inbox and sent folders
      console.log('Fetching inbox emails...');
      const inboxEmails = await this.fetchEmails('INBOX', 15); // Limited to 15 most recent emails
      console.log(`Fetched ${inboxEmails.length} inbox emails`);

      console.log('Fetching sent emails...');
      const sentEmails = await this.fetchEmails('[Gmail]/Sent Mail', 10); // Limited to 10 most recent sent emails
      console.log(`Fetched ${sentEmails.length} sent emails`);

      const allEmails = [...inboxEmails, ...sentEmails];
      console.log(`Total emails to process: ${allEmails.length}`);

      if (allEmails.length === 0) {
        console.log('No emails found in any folder');
        this.disconnect();
        return { success: true, count: 0 };
      }

      // Store emails in database
      let savedCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      
      for (const emailData of allEmails) {
        try {
          console.log(`Processing email: ${emailData.subject}`);
          console.log(`From data:`, emailData.from);
          
          // Validate email data before saving
          if (!emailData.from.address || emailData.from.address.trim() === '') {
            console.log(`Skipping email with empty from address: ${emailData.subject}`);
            skippedCount++;
            continue;
          }
          
          // Ensure from address is a valid email
          if (!emailData.from.address.includes('@')) {
            console.log(`Skipping email with invalid from address: ${emailData.from.address}`);
            skippedCount++;
            continue;
          }
          
          await this.saveEmailToDatabase(emailData, accountId);
          savedCount++;
          console.log(`Saved email ${savedCount}: ${emailData.subject} from ${emailData.from.address}`);
        } catch (error) {
          console.error('Error saving email:', emailData.subject, error);
          failedCount++;
          // Continue with other emails even if one fails
        }
      }
      
      console.log(`Email sync summary: ${savedCount} saved, ${skippedCount} skipped, ${failedCount} failed out of ${inboxEmails.length} total`);
      this.disconnect();
      console.log(`Gmail sync completed: ${savedCount} emails saved out of ${inboxEmails.length} fetched`);
      return { success: true, count: savedCount };
    } catch (error) {
      console.error('Gmail IMAP sync error:', error);
      try {
        this.disconnect();
      } catch (disconnectError) {
        console.error('Error disconnecting:', disconnectError);
      }
      throw error;
    }
  }

  private async saveEmailToDatabase(emailData: EmailData, accountId: string) {
    console.log(`Checking for existing email with messageId: ${emailData.messageId}`);
    
    // Check if email already exists
    const existingEmail = await db.email.findFirst({
      where: {
        internetMessageId: emailData.messageId,
        thread: { accountId }
      }
    });

    if (existingEmail) {
      console.log(`Email already exists, skipping: ${emailData.subject}`);
      return; // Skip if already exists
    }

    console.log(`Saving new email: ${emailData.subject}`);

    // Create or find email addresses - ensure we pass clean objects
    const fromAddress = await this.findOrCreateEmailAddress({
      name: emailData.from.name,
      address: emailData.from.address
    }, accountId);
    
    const toAddresses = await Promise.all(
      emailData.to.map(addr => this.findOrCreateEmailAddress({
        name: addr.name,
        address: addr.address
      }, accountId))
    );
    
    const ccAddresses = emailData.cc ? await Promise.all(
      emailData.cc.map(addr => this.findOrCreateEmailAddress({
        name: addr.name,
        address: addr.address
      }, accountId))
    ) : [];

    // Create thread if it doesn't exist
    const threadId = await this.findOrCreateThread(emailData, accountId);

    // Create email record
    console.log('Creating email with fromId:', fromAddress.id, 'for address:', fromAddress.address);
    
    const createdEmail = await db.email.create({
      data: {
        threadId,
        internetMessageId: emailData.messageId,
        subject: emailData.subject,
        body: emailData.body,
        bodySnippet: emailData.bodySnippet,
        sentAt: emailData.date,
        receivedAt: emailData.date,
        createdTime: new Date(),
        lastModifiedTime: new Date(),
        fromId: fromAddress.id,
        hasAttachments: emailData.hasAttachments,
        sysLabels: [emailData.folder.toLowerCase()],
        keywords: [],
        sysClassifications: [],
        emailLabel: emailData.folder === 'INBOX' ? 'inbox' : 
                   emailData.folder === 'SENT' ? 'sent' : 'draft',
        to: {
          connect: toAddresses.map(addr => ({ id: addr.id }))
        },
        cc: ccAddresses.length > 0 ? {
          connect: ccAddresses.map(addr => ({ id: addr.id }))
        } : undefined,
        internetHeaders: [],
        omitted: []
      },
      include: {
        from: true
      }
    });
    
    console.log('Created email with from data:', {
      emailId: createdEmail.id,
      fromId: createdEmail.fromId,
      from: createdEmail.from
    });
  }

  private async findOrCreateEmailAddress(
    address: { name?: string; address: string }, 
    accountId: string
  ) {
    console.log('Finding/creating email address:', address);
    
    // Validate address format
    if (!address.address || !address.address.includes('@')) {
      throw new Error(`Invalid email address: ${address.address}`);
    }
    
    const cleanAddress = address.address.trim().toLowerCase();
    const cleanName = address.name?.trim() || null;
    
    const existing = await db.emailAddress.findFirst({
      where: {
        address: cleanAddress,
        accountId
      }
    });

    if (existing) {
      console.log('Found existing email address:', existing);
      return existing;
    }

    const created = await db.emailAddress.create({
      data: {
        address: cleanAddress,
        name: cleanName,
        accountId
      }
    });
    
    console.log('Created new email address:', created);
    return created;
  }

  private async findOrCreateThread(emailData: EmailData, accountId: string): Promise<string> {
    // Try to find existing thread by subject (simplified approach)
    const subjectClean = emailData.subject.replace(/^(Re:|Fwd?:)\s*/i, '').trim();
    
    const existingThread = await db.thread.findFirst({
      where: {
        subject: {
          contains: subjectClean,
          mode: 'insensitive'
        },
        accountId
      }
    });

    if (existingThread) {
      // Update last message date and participant IDs
      const allParticipants = new Set([
        ...existingThread.participantIds,
        emailData.from.address,
        ...emailData.to.map(addr => addr.address)
      ]);
      
      await db.thread.update({
        where: { id: existingThread.id },
        data: { 
          lastMessageDate: emailData.date,
          participantIds: Array.from(allParticipants).filter(id => id && id.trim() !== '')
        }
      });
      return existingThread.id;
    }

    // Create participant IDs array, filtering out empty values
    const participantIds = [
      emailData.from.address,
      ...emailData.to.map(addr => addr.address),
      ...(emailData.cc || []).map(addr => addr.address)
    ].filter(addr => addr && addr.trim() !== '' && addr.includes('@'));

    console.log('Creating thread with participants:', participantIds);

    // Create new thread
    const thread = await db.thread.create({
      data: {
        subject: emailData.subject,
        lastMessageDate: emailData.date,
        accountId,
        participantIds,
        inboxStatus: emailData.folder === 'INBOX',
        sentStatus: emailData.folder === 'SENT',
        draftStatus: emailData.folder === 'DRAFTS'
      }
    });

    return thread.id;
  }
}