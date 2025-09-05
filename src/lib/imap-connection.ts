import { createConnection } from 'net'
import { connect as tlsConnect } from 'tls'

interface ImapConfig {
  email: string
  password: string
  host: string
  port: number
  secure: boolean
}

export async function createImapConnection(config: ImapConfig): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Connection timeout'))
    }, 10000) // 10 seconds

    try {
      if (config.secure) {
        // Use TLS connection for secure IMAP
        const socket = tlsConnect({
          host: config.host,
          port: config.port,
          rejectUnauthorized: false
        }, () => {
          clearTimeout(timeout)
          socket.end()
          resolve()
        })

        socket.on('error', (err) => {
          clearTimeout(timeout)
          reject(err)
        })
      } else {
        // Use regular TCP connection
        const socket = createConnection({
          host: config.host,
          port: config.port
        }, () => {
          clearTimeout(timeout)
          socket.end()
          resolve()
        })

        socket.on('error', (err) => {
          clearTimeout(timeout)
          reject(err)
        })
      }
    } catch (error) {
      clearTimeout(timeout)
      reject(error)
    }
  })
}