/**
 * Module Web Worker that runs track analysis off the main thread.
 * Post { id, pcm, sampleRate } (transfer pcm.buffer); it answers with
 * { id, analysis } or { id, error }.
 */
import type { TrackAnalysis } from '../types'
import { analyzeTrack } from './analyzeTrack'

export interface AnalysisRequest {
  id: string
  pcm: Float32Array
  sampleRate: number
}

export type AnalysisResponse = { id: string; analysis: TrackAnalysis } | { id: string; error: string }

self.onmessage = (event: MessageEvent<AnalysisRequest>) => {
  const { id, pcm, sampleRate } = event.data
  let response: AnalysisResponse
  try {
    response = { id, analysis: analyzeTrack(pcm, sampleRate) }
  } catch (err) {
    response = { id, error: err instanceof Error ? err.message : String(err) }
  }
  self.postMessage(response)
}
