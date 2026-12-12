const WHOLESALE_GOODS = ['vegetables', 'boar', 'stone', 'cattle']

// The good on this card that matches what that action space already gives.
// Only the cards sitting on round spaces 8–11 qualify. Those four spaces are
// Vegetable Seeds, Pig Market, Eastern Quarry, and Cattle Market, in an order
// that changes from game to game.
function correspondingGood(game, actionId) {
  const round = game.getActionSpaceRound(actionId)
  if (typeof round !== 'number' || round < 8 || round > 11) {
    return null
  }
  const action = game.getActionById(actionId)
  if (!action) {
    return null
  }
  const provided = {
    ...(action.accumulates || {}),
    ...(action.gives || {}),
  }
  return WHOLESALE_GOODS.find(good => provided[good]) || null
}

function goodsOnCard(game, card) {
  const goods = game.cardState(card.id).goods
  return Array.isArray(goods) ? goods : []
}

function removeGood(game, card, good) {
  const goods = goodsOnCard(game, card)
  const index = goods.indexOf(good)
  if (index === -1) {
    return false
  }
  goods.splice(index, 1)
  return true
}

module.exports = {
  id: "wholesaler-b137",
  name: "Wholesaler",
  deck: "occupationB",
  number: 137,
  type: "occupation",
  players: "3+",
  text: "Place 1 vegetable, 1 wild boar, 1 stone, and 1 cattle on this card. Each time you use an action space card on round spaces 8 to 11, you get the corresponding good from this card.",
  onPlay(game, _player) {
    game.cardState(this.id).goods = ['vegetables', 'boar', 'stone', 'cattle']
  },
  // Market animals are placed in one batch. The extra animal has to join that
  // batch, or the market animal can fill the only spot and the bonus is lost.
  matches_onBeforePlaceAccumulatedAnimals(game, _player, actionId, resource) {
    const good = correspondingGood(game, actionId)
    return !!good && good === resource && goodsOnCard(game, this).includes(good)
  },
  onBeforePlaceAccumulatedAnimals(game, player, actionId) {
    const good = correspondingGood(game, actionId)
    if (!removeGood(game, this, good)) {
      return 0
    }
    game.log.add({
      template: '{player} gets 1 {animal} from {card}',
      args: { player, animal: good, card: this },
    })
    return 1
  },
  matches_onAction(game, _player, actionId) {
    const good = correspondingGood(game, actionId)
    if (!good || good === 'boar' || good === 'cattle') {
      return false
    }
    return goodsOnCard(game, this).includes(good)
  },
  onAction(game, player, actionId) {
    const good = correspondingGood(game, actionId)
    if (!removeGood(game, this, good)) {
      return
    }
    player.addResource(good, 1)
    game.log.add({
      template: '{player} gets 1 {resource} from {card}',
      args: { player, resource: good, card: this },
    })
  },
}
