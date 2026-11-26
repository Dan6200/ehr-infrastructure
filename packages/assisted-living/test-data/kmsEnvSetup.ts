import dotenv from 'dotenv'
import path from 'path'

// Explicit shell values take precedence over local files.
dotenv.config({ path: path.resolve(__dirname, '../.env.local') })
dotenv.config({ path: path.resolve(__dirname, '../.env') })
