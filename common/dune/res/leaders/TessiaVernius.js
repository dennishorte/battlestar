'use strict'

const deckEngine = require('../../systems/deckEngine.js')
const factions = require('../../systems/factions.js')
const constants = require('../constants.js')

const SNOOPER_REWARDS = [
  'Discard a card for 1 Spice',
  'Emperor: Spy. Guild: 3 Solari. Bene Gesserit: Intrigue. Fremen: Water',
  '+1 Influence on that track',
  'Emperor: Spy. Guild: 3 Solari. Bene Gesserit: Intrigue. Fremen: Water, and +1 Influence',
]

function boardFor(game, player) {
  return game.state.snoopers && game.state.snoopers[player.name]
}

function payTrackReward(game, player, faction) {
  game.log.add({
    template: '{player}: Careful Observation — {faction} 4-Influence reward',
    args: { player, faction },
  })
  factions.payFactionBonus(game, player, faction, { reward: true })
}

module.exports = {
  name: 'Tessia Vernius',
  source: 'Rise of Ix',
  compatibility: 'All',
  house: 'Vernius',
  startingEffect: null,
  leaderAbility: 'Careful Observation\nGame Start: Put a Snooper token at 2 Influence on each Influence track.\nWhenever you reach a Snooper, move it to the topmost uncovered reward and take that reward:\n· You may discard a card for 1 Spice. The Snooper still moves.\n· Emperor: a Spy. Spacing Guild: 3 Solari. Bene Gesserit: an Intrigue card. Fremen: 1 Water\n· +1 Influence on that Snooper\'s track\n· That same reward, and +1 Influence on that track\nIf you receive that reward and reach 4 Influence in the same action, you receive it twice. Reaching 4 still awards the Alliance.',
  signetRingAbility: 'Duplicity\nYou may lose 1 Influence:\n· +1 Influence with a Faction that still has a Snooper token on its track',
  snooperRewards: SNOOPER_REWARDS,
  complexity: 4,

  onAssign(game, player) {
    if (!game.state.snoopers) {
      game.state.snoopers = {}
    }
    game.state.snoopers[player.name] = {
      tracks: [...constants.FACTIONS],
      claimed: [],
    }
  },

  onGainInfluence(game, player, faction, next, prev) {
    const board = boardFor(game, player)
    if (!board || !(prev < 2 && next >= 2) || !board.tracks.includes(faction)) {
      return
    }
    if (board.claimed.length >= SNOOPER_REWARDS.length) {
      return
    }

    board.tracks = board.tracks.filter(id => id !== faction)
    board.claimed.push(faction)
    const index = board.claimed.length - 1

    game.log.add({
      template: '{player} moves the {faction} Snooper onto Careful Observation',
      args: { player, faction },
    })

    if (index === 0) {
      const hand = game.zones.byId(`${player.name}.hand`).cardlist()
      if (hand.length === 0) {
        return
      }
      const [choice] = game.actions.choose(player, [
        game.actions.option({ id: 'pass', title: 'Do not discard' }),
        ...hand.map(card => game.actions.cardOption(card, 'imperium-card')),
      ], { title: 'Careful Observation: discard a card for 1 Spice' })
      const choiceId = choice.id
      if (!choiceId || choiceId === 'pass') {
        return
      }
      const card = hand.find(candidate => candidate.id === choiceId)
        || hand.find(candidate => candidate.name === choice)
      if (!card) {
        return
      }
      deckEngine.discardCard(game, player, card)
      player.incrementCounter('spice', 1, { silent: true })
      game.log.add({
        template: '{player}: Careful Observation — +1 Spice',
        args: { player },
      })
      return
    }

    if (index === 1) {
      payTrackReward(game, player, faction)
    }
    if (index === 2) {
      factions.gainInfluence(game, player, faction, 1)
    }
    if (index === 3) {
      // The reward pays the 4-influence bonus on its own. The extra influence
      // is real, so landing on 4 pays that bonus a second time and awards the Alliance.
      payTrackReward(game, player, faction)
      factions.gainInfluence(game, player, faction, 1)
    }
  },

  resolveSignetRing(game, player) {
    const board = boardFor(game, player)
    if (!board) {
      return
    }
    const canLose = constants.FACTIONS.filter(faction => player.getInfluence(faction) > 0)
    const canGain = board.tracks.filter(faction => constants.FACTIONS.includes(faction))
    if (canLose.length === 0 || canGain.length === 0) {
      return
    }

    const [loseChoice] = game.actions.choose(player, [
      game.actions.option({ id: 'pass', title: 'Pass' }),
      ...canLose.map(faction => (
        game.actions.option({ id: faction, title: faction, kind: 'faction' })
      )),
    ], { title: 'Duplicity: lose 1 Influence' })
    const loseFaction = loseChoice.id
    if (!loseFaction || loseFaction === 'pass' || !canLose.includes(loseFaction)) {
      return
    }
    factions.loseInfluence(game, player, loseFaction, 1)

    const [gainChoice] = game.actions.choose(player, canGain.map(faction => (
      game.actions.option({ id: faction, title: faction, kind: 'faction' })
    )), { title: 'Duplicity: gain 1 Influence' })
    const gainFaction = gainChoice.id
    if (!canGain.includes(gainFaction)) {
      return
    }
    factions.gainInfluence(game, player, gainFaction, 1)
  },
}
