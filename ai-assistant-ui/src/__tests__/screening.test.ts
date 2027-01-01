import { describe, expect, it } from 'vitest'
import { getScreeningDates } from '@/config'
import { firstUpcomingShowing, isSameScreening, toIsoDate, type Screening } from '@/lib/screening'

const screening: Screening = {
  movieTitle: 'Inception',
  showDate: '2027-01-02',
  showTime: '7:30 PM',
  format: 'IMAX 70mm',
  cinemaId: 'flagship-lincoln',
}

describe('isSameScreening', () => {
  it('accepts an event for the same screening, ignoring letter case', () => {
    expect(isSameScreening({ ...screening, movieTitle: 'INCEPTION', showTime: '7:30 pm' }, screening)).toBe(true)
  })

  it.each([
    { movieTitle: 'Dune' },
    { showDate: '2027-01-03' },
    { showTime: '9:30 PM' },
    { format: 'Dolby Cinema' },
    { cinemaId: 'west-end-pavilion' },
  ])('rejects an event that differs in %o', (diff) => {
    expect(isSameScreening({ ...screening, ...diff }, screening)).toBe(false)
  })

  it('rejects an event with missing fields and any event while nothing is selected', () => {
    expect(isSameScreening({ movieTitle: 'Inception', showTime: '7:30 PM' }, screening)).toBe(false)
    expect(isSameScreening(screening, null)).toBe(false)
  })
})

describe('screening dates', () => {
  it('formats the local calendar date, not the UTC one', () => {
    expect(toIsoDate(new Date(2027, 0, 2, 0, 5))).toBe('2027-01-02')
    expect(toIsoDate(new Date(2027, 0, 2, 23, 55))).toBe('2027-01-02')
  })

  it('gives every selectable day its ISO date, across a year boundary', () => {
    expect(getScreeningDates(undefined, new Date(2026, 11, 30, 12)).map((d) => d.id)).toEqual([
      '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ])
  })

  it.each([
    ['2027-01-21', '2027-01-21'],
    ['2026-12-01', '2027-01-05'],
    ['Summer 2027', '2027-01-05'],
  ])('starts a film released on %s on %s', (releaseDate, first) => {
    expect(getScreeningDates(releaseDate, new Date(2027, 0, 5, 12))[0].id).toBe(first)
  })
})

describe('firstUpcomingShowing', () => {
  const dates = ['2027-01-05', '2027-01-06']

  it('skips showings that have started', () => {
    expect(firstUpcomingShowing(dates, ['12:15 PM', '7:30 PM'], new Date(2027, 0, 5, 13, 0))).toEqual({
      showDate: '2027-01-05',
      showTime: '7:30 PM',
    })
  })

  it('moves to the next date when the day is over', () => {
    expect(firstUpcomingShowing(dates, ['12:15 PM', '7:30 PM'], new Date(2027, 0, 5, 23, 0))).toEqual({
      showDate: '2027-01-06',
      showTime: '12:15 PM',
    })
  })
})
