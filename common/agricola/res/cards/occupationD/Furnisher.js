module.exports = {
  id: "furnisher-d096",
  name: "Furnisher",
  deck: "occupationD",
  number: 96,
  type: "occupation",
  players: "1+",
  text: "When you play this card, you immediately get 2 wood. After each new room you build, you can build or play 1 improvement for 1 wood less.",
  onPlay(game, player) {
    player.addResource('wood', 2)
    game.log.add({
      template: '{player} gets 2 wood from {card}',
      args: { player , card: this},
    })
  },
  onBuildRoom(game, player, _roomType, count = 1) {
    const times = count > 0 ? count : 1
    for (let i = 0; i < times; i++) {
      game.log.add({
        template: '{player} may build or play an improvement for 1 wood less',
        args: { player },
      })
      // Keep the discount on for the whole offer. Cost checks run many times
      // before payment, so the flag must not be spent on the first lookup.
      const previous = player.furnisherDiscount
      player.furnisherDiscount = true
      try {
        game.actions.buildImprovement(player)
      }
      finally {
        player.furnisherDiscount = previous
      }
    }
  },
  modifyImprovementCost(player, cost) {
    if (player.furnisherDiscount && cost.wood && cost.wood > 0) {
      return { ...cost, wood: cost.wood - 1 }
    }
    return cost
  },
}
