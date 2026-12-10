'use strict'

const dreadnoughts = require('../../../systems/dreadnoughts.js')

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
    const garrisonChoices = () => dreadnoughts.listGarrisonChoices(game, player, DEPLOY_LIMIT)
    const canDeploy = garrisonChoices().some(option => option.troops > 0 || option.ships > 0)

    const choices = []
    if (game.state.shieldWall) {
      choices.push(game.actions.option({ id: 'shield', title: 'Blow the Shield Wall' }))
    }
    if (canDeploy) {
      choices.push(game.actions.option({ id: 'deploy', title: 'Deploy up to 4 Troops to Conflict' }))
    }
    choices.push(game.actions.option({ id: 'pass', title: 'Pass' }))
    const [choice] = game.actions.choose(player, choices, { title: 'Detonation' })
    const chId = typeof choice === 'object' ? choice.id : choice
    const isShield = chId === 'shield' || (typeof choice === 'string' && choice.includes('Shield Wall'))
    const isDeploy = chId === 'deploy' || (typeof choice === 'string' && choice.includes('Deploy'))
    if (isShield) {
      game.state.shieldWall = false
      game.log.add({ template: '{player} destroys the Shield Wall!', args: { player } })
    }
    else if (isDeploy) {
      const picked = dreadnoughts.chooseDeployment(game, player, garrisonChoices, {
        title: 'Deploy troops to the Conflict',
      })
      if (picked && (picked.troops > 0 || picked.ships > 0)) {
        dreadnoughts.deploySelected(game, player, picked.troops, picked.ships)
      }
    }
  },

}
