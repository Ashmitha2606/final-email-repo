import nodemailer from 'nodemailer';

interface EmailAddress {
  name: string;
  address: string;
}

interface SendEmailOptions {
  from: EmailAddress;
  to: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject: string;
  body: string;
  replyTo?: EmailAddress;
  inReplyTo?: string;
  references?: string;
}

export async function sendEmailViaGmailSMTP(
  email: string,
  appPassword: string,
  options: SendEmailOptions
) {
  console.log('Sending email via Gmail SMTP:', {
    from: email,
    to: options.to.map(t => t.address),
    subject: options.subject
  });

  // Create transporter using Gmail SMTP with explicit settings
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: email,
      pass: appPassword,
    },
    tls: {
      rejectUnauthorized: false
    }
  });

  // Test the connection
  try {
    await transporter.verify();
    console.log('Gmail SMTP connection verified successfully');
  } catch (verifyError) {
    console.error('Gmail SMTP connection verification failed:', verifyError);
    throw new Error(`Gmail SMTP connection failed: ${verifyError instanceof Error ? verifyError.message : 'Unknown error'}`);
  }

  // Format addresses for nodemailer
  const formatAddress = (addr: EmailAddress) => {
    if (addr.name && addr.name.trim() !== '') {
      return `"${addr.name}" <${addr.address}>`;
    }
    return addr.address;
  };
  
  const mailOptions = {
    from: formatAddress(options.from),
    to: options.to.map(formatAddress).join(', '),
    cc: options.cc?.length ? options.cc.map(formatAddress).join(', ') : undefined,
    bcc: options.bcc?.length ? options.bcc.map(formatAddress).join(', ') : undefined,
    subject: options.subject,
    html: options.body,
    replyTo: options.replyTo ? formatAddress(options.replyTo) : undefined,
    inReplyTo: options.inReplyTo,
    references: options.references,
  };

  console.log('Mail options:', {
    from: mailOptions.from,
    to: mailOptions.to,
    subject: mailOptions.subject,
    hasBody: !!mailOptions.html
  });

  try {
    const result = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully:', result.messageId);
    return {
      success: true,
      messageId: result.messageId,
    };
  } catch (error) {
    console.error('Gmail SMTP send error:', error);
    
    // Provide more specific error messages
    if (error instanceof Error) {
      if (error.message.includes('Invalid login')) {
        throw new Error('Gmail authentication failed. Please check your email and app password.');
      } else if (error.message.includes('ENOTFOUND')) {
        throw new Error('Network error: Unable to connect to Gmail SMTP server.');
      } else if (error.message.includes('EAUTH')) {
        throw new Error('Gmail authentication error. Make sure you\'re using an app password, not your regular password.');
      }
    }
    
    throw error;
  }
}