function vegetablesReceived(player) {
  return Math.min(
    player.getMajorImprovementCount(),
    player.playedMinorImprovements.length,
    player.getOccupationCount()
  )
}

module.exports = {
  id: "village-peasant-b133",
  name: "Village Peasant",
  deck: "occupationB",
  number: 133,
  type: "occupation",
  players: "3+",
  text: "At the start of scoring, you get a number of vegetables equal to the smallest of the numbers of major improvements, minor improvements, and occupations you have.",
  matches_onStartScoring(_game, player) {
    return vegetablesReceived(player) > 0
  },
  onStartScoring(game, player) {
    const count = vegetablesReceived(player)
    player.addResource('vegetables', count)
    game.log.add({
      template: '{player} gets {amount} vegetables from {card}',
      args: { player, amount: count, card: this },
    })
  },
}
