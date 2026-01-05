#!/usr/bin/env node
// Test script for file path input
// Usage:
// 1. Set environment variables for credentials (optional)
// 2. node test-with-file.js <path-to-image>
// Example: node test-with-file.js ./test-image.png

import { resolve } from 'node:path'
import { existsSync } from 'node:fs'

// Get credentials from environment variables or use defaults
const TEST_APP_ID = process.env.TEST_APP_ID || 'cli_xxx'
const TEST_APP_SECRET = process.env.TEST_APP_SECRET || 'cphIbnYLma_xxx'
const TEST_PLATFORM = process.env.TEST_PLATFORM || 'feishu' // or 'lark'

// Get file path from command line argument
const filePath = process.argv[2]

if (!filePath) {
  console.error('❌ Error: No file path provided')
  console.error('Usage: node test-with-file.js <path-to-image>')
  console.error('Example: node test-with-file.js ./test-image.png')
  process.exit(1)
}

// Verify file exists before setting up the test
const absolutePath = resolve(filePath)
if (!existsSync(absolutePath)) {
  console.error(`❌ Error: File not found: ${absolutePath}`)
  process.exit(1)
}

// Simulate @actions/core inputs
// GitHub Actions passes inputs via environment variables: INPUT_<NAME> (uppercase, hyphens become underscores)
process.env['INPUT_PLATFORM'] = TEST_PLATFORM
process.env['INPUT_APP-ID'] = TEST_APP_ID
process.env['INPUT_APP-SECRET'] = TEST_APP_SECRET
process.env['INPUT_IMAGE'] = filePath // Pass file path directly

console.log('🧪 Testing GitHub Action with file path...')
console.log(`Platform: ${TEST_PLATFORM}`)
console.log(`App ID: ${TEST_APP_ID.substring(0, 10)}...`)
console.log(`File path: ${filePath}`)
console.log(`Absolute path: ${absolutePath}`)
console.log('---')

// Run the main script
import('./src/index.js').catch(err => {
  console.error('❌ Error:', err)
  process.exit(1)
})
