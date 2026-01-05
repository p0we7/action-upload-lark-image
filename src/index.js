import { Readable } from 'node:stream'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import * as core from '@actions/core'
import lark from '@larksuiteoapi/node-sdk'

/**
 * Detect input type: base64 or file path
 */
function detectInputType(input) {
  // Strategy 1: Check for data URI prefix
  if (input.startsWith('data:image/')) {
    return 'base64'
  }

  // Strategy 2: Check for file path patterns
  // Windows: C:\, D:\, \\
  // Unix/Linux: /, ./, ../
  const pathPatterns = [
    /^[a-zA-Z]:[\\\/]/, // Windows absolute path: C:\, D:/
    /^[\\\/]/, // Unix absolute path: /
    /^\.[\\\/]/, // Relative path: ./
    /^\.\.[\\\/]/, // Parent directory: ../
  ]

  if (pathPatterns.some(pattern => pattern.test(input))) {
    return 'filepath'
  }

  // Strategy 3: Check if it's pure base64
  // Base64 only contains A-Z, a-z, 0-9, +, /, = (padding)
  const base64Regex = /^[A-Za-z0-9+/]+=*$/
  if (base64Regex.test(input.trim())) {
    return 'base64'
  }

  // Strategy 4: Default to filepath (e.g., simple filename like "image.png")
  return 'filepath'
}

/**
 * Process file path and create readable stream
 */
async function processFilePath(filePath) {
  // Resolve to absolute path
  const absolutePath = resolve(filePath)

  // Check file exists
  if (!existsSync(absolutePath)) {
    throw new Error(`File not found: ${filePath}`)
  }

  // Check it's a file (not a directory)
  const stats = statSync(absolutePath)
  if (!stats.isFile()) {
    throw new Error(`Path is not a file: ${filePath}`)
  }

  // Check file size (Lark/Feishu limit: 10MB)
  const maxSize = 10 * 1024 * 1024 // 10MB
  if (stats.size > maxSize) {
    throw new Error(
      `File size exceeds 10MB limit: ${(stats.size / 1024 / 1024).toFixed(2)}MB`
    )
  }

  // Create read stream
  const stream = createReadStream(absolutePath)

  // Preserve original filename
  stream.path = basename(absolutePath)

  return stream
}

/**
 * Process base64 string and create readable stream
 */
function processBase64(base64String) {
  // Remove data URI prefix if present
  const base64Data = base64String.replace(/^data:image\/\w+;base64,/, '')

  // Extract image type from data URI (or default to png)
  const mimeMatch = base64String.match(/^data:image\/(\w+);base64,/)
  const imageType = mimeMatch ? mimeMatch[1] : 'png'

  // Convert to buffer
  const buffer = Buffer.from(base64Data, 'base64')

  // Check size limit
  const maxSize = 10 * 1024 * 1024 // 10MB
  if (buffer.length > maxSize) {
    throw new Error(
      `Image size exceeds 10MB limit: ${(buffer.length / 1024 / 1024).toFixed(2)}MB`
    )
  }

  // Convert to stream
  const stream = Readable.from(buffer)
  stream.path = `image.${imageType}`

  return stream
}

async function main() {
  try {
    const appId = core.getInput('app-id')
    const appSecret = core.getInput('app-secret')
    const image = core.getInput('image')
    const platform = core.getInput('platform')

    core.info('Starting image upload...')

    const result = await upload(platform, appId, appSecret, image)

    if (result.image_key) {
      core.info(`Image uploaded successfully, image_key: ${result.image_key}`)
      core.setOutput('image_key', result.image_key)
      return
    }
    core.setFailed(`Image upload failed: ${result.message}`)
  } catch (error) {
    core.setFailed(error.message)
  }
}

async function upload(platform, appId, appSecret, image) {
  const client = new lark.Client({
    appId: appId,
    appSecret: appSecret,
    disableTokenCache: false,
    domain: platform === 'feishu' ? lark.Domain.Feishu : lark.Domain.Lark,
  })

  // Detect input type and process accordingly
  const inputType = detectInputType(image)
  core.info(`Detected input type: ${inputType}`)

  let file
  try {
    if (inputType === 'filepath') {
      core.info(`Processing file path: ${image}`)
      file = await processFilePath(image)
      core.info(`File ready: ${file.path}`)
    } else {
      core.info('Processing base64 image')
      file = processBase64(image)
      core.info(`Base64 image processed: ${file.path}`)
    }
  } catch (error) {
    throw new Error(`Failed to process image: ${error.message}`)
  }

  try {
    const res = await client.im.v1.image.create({
      data: {
        image_type: 'message',
        image: file,
      },
    })

    core.info(`Response: ${JSON.stringify(res, null, 2)}`)

    // SDK returns the data object directly on success
    if (res.image_key) {
      return {
        image_key: res.image_key,
      }
    }

    // Handle error response
    return {
      message: `upload failed, code:${res.code}, message: ${res.msg || res.message}, full response: ${JSON.stringify(res)}`,
    }
  } catch (e) {
    core.error(`Exception: ${JSON.stringify(e, Object.getOwnPropertyNames(e))}`)
    return {
      message: `upload error, message: ${e.message || e}`,
    }
  }
}

main().catch(error => {
  core.setFailed(`Unhandled error: ${error.message}`)
})
