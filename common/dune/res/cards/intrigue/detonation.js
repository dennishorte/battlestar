'use strict'

const dreadnoughts = require('../../../systems/dreadnoughts.js')
const { breakShieldWall } = require('../../../systems/shieldWall.js')

const DEPLOY_LIMIT = 4

module.exports = {
  id: "detonation",
  name: "Detonation",
  source: "Uprising",
  compatibility: "All",
  count: 2,
  hasTech: false,
  hasShipping: false,
  hasResearch: false,
  hasSpies: false,
  hasSandworms: true,
  hasContracts: false,
  hasBattleIcons: false,
  hasSardaukar: false,
  isTwisted: false,
  vpsAvailable: 0,
  combatEffect: null,
  endgameEffect: null,
  plotText: "Blow the Shield Wall OR Deploy up to 4 Troops from your garrison to the Conflict",

  plotEffect(game, player) {
    const choices = []
    if (game.state.shieldWall) {
      choices.push(game.actions.option({ id: 'shield', title: 'Blow the Shield Wall' }))
    }
    if (dreadnoughts.canDeploy(game, player)) {
      choices.push(game.actions.option({ id: 'deploy', title: 'Deploy up to 4 Troops to Conflict' }))
    }
    choices.push(game.actions.option({ id: 'pass', title: 'Pass' }))
    const [choice] = game.actions.choose(player, choices, { title: 'Detonation' })
    if (choice.id === 'shield') {
      breakShieldWall(game, player)
    }
    else if (choice.id === 'deploy') {
      dreadnoughts.chooseDeployment(
        game,
        player,
        () => dreadnoughts.listGarrisonChoices(game, player, DEPLOY_LIMIT),
      )
    }
  },

}
