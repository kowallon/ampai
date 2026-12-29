import {
  MATCH_FORMAT_VERSION,
  type DangerousLoss,
  type Match,
  type SetPiece,
  type Shot,
} from './match'

type ShotV5 = Omit<Shot, 'aimHeight'>

/** Version 6 had no attacks. */
type MatchV6 = Omit<Match, 'formatVersion' | 'attacks'> & { formatVersion: 6 }

/** Version 5 had only the side of the aim, without its height. */
type MatchV5 = Omit<MatchV6, 'formatVersion' | 'events'> & {
  formatVersion: 5
  events: (ShotV5 | SetPiece | DangerousLoss)[]
}

type ShotV4 = Omit<ShotV5, 'aim' | 'goalkeeperHand'>

/** Version 4 had no own team, and shots without the aim and the goalkeeper's hand. */
type MatchV4 = Omit<MatchV5, 'formatVersion' | 'ownTeam' | 'events'> & {
  formatVersion: 4
  events: (ShotV4 | SetPiece | DangerousLoss)[]
}

type ShotV3 = Omit<ShotV4, 'highlighted'>
type OtherEventV3 = Omit<SetPiece, 'highlighted'> | Omit<DangerousLoss, 'highlighted'>

/** Version 3 had no highlighted events. */
type MatchV3 = Omit<MatchV4, 'formatVersion' | 'events'> & {
  formatVersion: 3
  events: (ShotV3 | OtherEventV3)[]
}

/** Version 2 had shots without assists. */
type MatchV2 = Omit<MatchV3, 'formatVersion' | 'events'> & {
  formatVersion: 2
  events: (Omit<ShotV3, 'assist'> | OtherEventV3)[]
}

/** Version 1 had no events. */
type MatchV1 = Omit<MatchV2, 'formatVersion' | 'events'> & { formatVersion: 1 }

/** Any version that may still be in the coach's browser. */
export type SavedMatch = Match | MatchV6 | MatchV5 | MatchV4 | MatchV3 | MatchV2 | MatchV1

/**
 * Converts a saved match to the current version, without changing the saved one.
 * Each step goes one version up, so an old match simply passes through all of them.
 */
export function upgradeMatch(saved: SavedMatch): Match {
  if (saved.formatVersion === 1) return upgradeMatch({ ...saved, formatVersion: 2, events: [] })
  if (saved.formatVersion === 2) {
    return upgradeMatch({
      ...saved,
      formatVersion: 3,
      // Null means "not filled in", because nobody has asked the coach about these assists.
      events: saved.events.map((event) =>
        event.type === 'shot' ? { ...event, assist: null } : event,
      ),
    })
  }
  if (saved.formatVersion === 3) {
    return upgradeMatch({
      ...saved,
      formatVersion: 4,
      events: saved.events.map((event) => ({ ...event, highlighted: false })),
    })
  }
  if (saved.formatVersion === 4) {
    return upgradeMatch({
      ...saved,
      formatVersion: 5,
      ownTeam: 'home',
      events: saved.events.map((event) =>
        event.type === 'shot' ? { ...event, aim: null, goalkeeperHand: null } : event,
      ),
    })
  }
  if (saved.formatVersion === 5) {
    return upgradeMatch({
      ...saved,
      formatVersion: 6,
      events: saved.events.map((event) =>
        event.type === 'shot' ? { ...event, aimHeight: null } : event,
      ),
    })
  }
  if (saved.formatVersion === 6) {
    return { ...saved, formatVersion: MATCH_FORMAT_VERSION, attacks: [] }
  }
  return saved
}
