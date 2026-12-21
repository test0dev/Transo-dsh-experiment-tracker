import {sha256} from '@noble/hashes/sha2.js'
import {bytesToHex} from '@noble/hashes/utils.js'

// SHA-256(raw bytes || UTF-8 ISO 8601 UTC mtime), no separator or newline.
export async function fingerprint(file:Blob,modified:number,signal:AbortSignal){
  const hash=sha256.create()
  const chunk=1024*1024
  for(let offset=0;offset<file.size;offset+=chunk){
    signal.throwIfAborted()
    const bytes=await file.slice(offset,offset+chunk).arrayBuffer()
    signal.throwIfAborted()
    hash.update(new Uint8Array(bytes))
  }
  hash.update(new TextEncoder().encode(new Date(modified).toISOString()))
  return bytesToHex(hash.digest())
}
