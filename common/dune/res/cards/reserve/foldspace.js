'use strict'

module.exports = {
  id: 'foldspace',
  name: 'Foldspace',
  source: 'Base',
  compatibility: 'Dune Imperium (Base Only)',
  count: 6,
  persuasionCost: 0,
  acquisitionBonus: null,
  passiveAbility: null,
  agentIcons: ['green', 'purple', 'yellow'],
  factionAccess: ['emperor', 'guild', 'bene-gesserit', 'fremen'],
  agentAbility: '· Draw a card\n· Trash this card',
  revealPersuasion: 0,
  revealSwords: 0,
  revealAbility: null,
  factionAffiliation: null,

  agentEffects: [
    {
      type: 'draw',
      amount: 1,
    },
    {
      type: 'trash-self',
    },
  ],
}
