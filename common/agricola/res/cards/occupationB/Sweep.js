const boardLayout = require('../../boardLayout.js')

// Round cards are stacked in columns. "Left of" the newest one is the revealed
// round card in the column immediately to its left, in the same vertical slot.
// That is the card beside it on the board, not the previous round number:
// round 5 sits beside round 2, and rounds 3 and 4 have no round card beside them.
function cardLeftOfMostRecentRound(game) {
  const mostRecentRound = game.getMostRecentlyRevealedRound()
  if (typeof mostRecentRound !== 'number' || mostRecentRound < 1) {
    return null
  }

  const playerCount = game.state.numPlayers
  const recent = boardLayout.getRoundSlotPosition(mostRecentRound - 1, playerCount)
  const placed = boardLayout.getActiveRoundCardPositions(
    game.state.roundCardDeck,
    playerCount,
    game.state.activeActions,
  )

  const left = placed.find(card =>
    card.col === recent.col - 1
    && card.rowStart < recent.rowEnd
    && recent.rowStart < card.rowEnd
  )
  return left ? left.id : null
}

module.exports = {
  id: "sweep-b120",
  name: "Sweep",
  deck: "occupationB",
  number: 120,
  type: "occupation",
  players: "1+",
  text: "Each time before you use the action space card left of the card that has been most recently placed on a round space, you get 2 clay.",
  matches_onBeforeAction(game, _player, actionId) {
    return actionId === cardLeftOfMostRecentRound(game)
  },
  onBeforeAction(_game, player, _actionId) {
    player.addResource('clay', 2)
  },
}
