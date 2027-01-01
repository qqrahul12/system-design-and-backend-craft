import type { Seat } from '@/services'

export interface SeatSightline {
  seatId: string
  horizontalAngle: number
  horizontalDescription: string
  verticalTilt: number
  verticalDescription: string
  fieldOfView: number
  fovDescription: string
  acousticScore: number
  acousticDescription: string
  overallExperienceScore: number
}

/** Middle of the seat numbers, where the screen's centre line runs. */
export function getCenterLine(seats: Seat[]): number {
  const numbers = seats.map((s) => s.number)
  return numbers.length > 0 ? (Math.min(...numbers) + Math.max(...numbers)) / 2 : 0
}

/** An estimate from the seat's position, not a measurement. */
export function getSeatSightline({ id: seatId, row, number }: Seat, centerLine: number): SeatSightline {
  const colOffset = Math.abs(number - centerLine)

  let hDeg = 0
  let vDeg = 0
  let fovDeg = 0
  let hDesc = ''
  let vDesc = ''
  let fovDesc = ''
  let acousticScore = 90
  let acousticDesc = ''

  if (row === 'A') {
    hDeg = Math.round(colOffset * 14 * 10) / 10
    vDeg = 28
    fovDeg = 58
    hDesc = colOffset <= 0.5 ? 'Center Axis' : colOffset <= 1.5 ? 'Moderate Angle' : 'Acute Side Angle'
    vDesc = 'High Neck Incline (Front Row)'
    fovDesc = 'Full IMAX Peripheral Immersion'
    acousticScore = colOffset <= 0.5 ? 82 : 74
    acousticDesc = 'Direct Screen Baffle Sound'
  } else if (row === 'B') {
    hDeg = Math.round(colOffset * 10 * 10) / 10
    vDeg = 20
    fovDeg = 49
    hDesc = colOffset <= 0.5 ? 'Center Sightline' : colOffset <= 1.5 ? 'Comfortable Angle' : 'Wide Angle'
    vDesc = 'Slight Neck Tilt'
    fovDesc = 'Wide Panoramic Field'
    acousticScore = colOffset <= 0.5 ? 90 : 83
    acousticDesc = 'Clear Left/Right Separation'
  } else if (row === 'C') {
    hDeg = Math.round(colOffset * 7 * 10) / 10
    vDeg = 14
    fovDeg = 43
    hDesc = colOffset <= 0.5 ? '0° Dead Center Reference' : colOffset <= 1.5 ? 'Subtle 10° Offset' : '17° Peripheral'
    vDesc = 'SMPTE Master Standard (<15° Ideal)'
    fovDesc = 'THX Reference 43° Optical Sweet Spot'
    acousticScore = colOffset <= 0.5 ? 99 : 92
    acousticDesc = colOffset <= 0.5 ? 'Dolby Atmos Spatial Calibration Center' : 'Balanced Surround Matrix'
  } else if (row === 'D') {
    hDeg = Math.round(colOffset * 5.5 * 10) / 10
    vDeg = 9
    fovDeg = 36
    hDesc = colOffset <= 0.5 ? 'Center Axis Alignment' : colOffset <= 1.5 ? 'Gentle 8° Angle' : '14° Soft Angle'
    vDesc = 'Relaxed Recliner Eye-Level'
    fovDesc = 'SMPTE Standard 36° Cinematic FOV'
    acousticScore = colOffset <= 0.5 ? 98 : 91
    acousticDesc = colOffset <= 0.5 ? 'Atmos Focal Core with Sub-Bass Presence' : 'Rich Spatial Acoustic Envelope'
  } else {
    hDeg = Math.round(colOffset * 4.5 * 10) / 10
    vDeg = 5
    fovDeg = 29
    hDesc = colOffset <= 0.5 ? 'Level Center' : colOffset <= 1.5 ? '7° Offset' : '11° Offset'
    vDesc = 'Level Horizontal Viewing'
    fovDesc = 'Standard Theatrical Framing'
    acousticScore = colOffset <= 0.5 ? 86 : 78
    acousticDesc = 'Rear Surround Proximity'
  }

  const anglePenalty = hDeg * 0.8
  const overallScore = Math.max(65, Math.min(99, Math.round(acousticScore * 0.5 + (50 - anglePenalty) * 0.5 + (vDeg <= 15 ? 10 : 0))))

  return {
    seatId,
    horizontalAngle: hDeg,
    horizontalDescription: hDesc,
    verticalTilt: vDeg,
    verticalDescription: vDesc,
    fieldOfView: fovDeg,
    fovDescription: fovDesc,
    acousticScore,
    acousticDescription: acousticDesc,
    overallExperienceScore: overallScore,
  }
}

export function getSeatPhysicalRotation({ row, number }: Seat, centerLine: number): number {
  const offset = number - centerLine

  const rowMultiplier = row === 'A' ? 3.6 : row === 'B' ? 2.8 : row === 'C' ? 2.2 : row === 'D' ? 1.6 : 1.2
  return Math.round(-offset * rowMultiplier * 10) / 10
}
