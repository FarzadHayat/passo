import { describe, expect, it } from 'vitest'
import { isAudioFile, parseTrackName } from './trackName'

describe('parseTrackName', () => {
  it('splits artist and title and drops track numbers', () => {
    expect(parseTrackName('03 - Adele - Easy On Me (Zouk Remix).mp3')).toEqual({
      artist: 'Adele',
      title: 'Easy On Me (Zouk Remix)',
    })
    expect(parseTrackName('12. DJ Kakah - Miles Away.m4a')).toEqual({
      artist: 'DJ Kakah',
      title: 'Miles Away',
    })
  })

  it('keeps a bare title', () => {
    expect(parseTrackName('Criola.flac')).toEqual({ artist: '', title: 'Criola' })
  })
})

describe('isAudioFile', () => {
  it('accepts audio by type or extension', () => {
    expect(isAudioFile({ name: 'a.mp3', type: '' })).toBe(true)
    expect(isAudioFile({ name: 'a', type: 'audio/mpeg' })).toBe(true)
    expect(isAudioFile({ name: 'cover.jpg', type: 'image/jpeg' })).toBe(false)
  })
})
