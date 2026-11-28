import { describe, expect, it } from 'vitest'
import { createSilentWavBytes } from './mediaSession'

describe('createSilentWavBytes', () => {
  it('builds a valid RIFF/WAVE mono 16-bit PCM header with silent samples', () => {
    const bytes = createSilentWavBytes(1, 8000)
    // 44-byte header + 8000 samples * 2 bytes
    expect(bytes.byteLength).toBe(44 + 16000)

    const view = new DataView(bytes.buffer)
    const ascii = (offset: number, len: number) =>
      String.fromCharCode(...bytes.slice(offset, offset + len))

    expect(ascii(0, 4)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(36 + 16000)
    expect(ascii(8, 4)).toBe('WAVE')
    expect(ascii(12, 4)).toBe('fmt ')
    expect(view.getUint16(20, true)).toBe(1) // PCM
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(8000)
    expect(view.getUint16(34, true)).toBe(16)
    expect(ascii(36, 4)).toBe('data')
    expect(view.getUint32(40, true)).toBe(16000)

    // Verify PCM data payload is pure silence (0)
    for (let i = 44; i < bytes.byteLength; i += 1) {
      expect(bytes[i]).toBe(0)
    }
  })
})
