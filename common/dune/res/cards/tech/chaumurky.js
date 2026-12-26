'use strict'

module.exports = {
  id: 'chaumurky',
  name: 'Chaumurky',
  source: 'Rise of Ix',
  compatibility: 'Rise of Ix',
  spiceCost: 4,
  acquisitionBonus: '+2 Intrigue cards',
  effect: 'Endgame: You win tiebreakers',
  timing: 'endgame',
  hasShipping: false,
  hasSpies: false,
  hasSandworms: false,
  hasContracts: false,
  hasBattleIcons: false,
  hasSardaukar: false,
  vpsAvailable: 0,

  onAcquire(game, player, card, { resolveEffect }) {
    resolveEffect(game, player, { type: 'intrigue', amount: 2 }, null, card.name)
  },
}
