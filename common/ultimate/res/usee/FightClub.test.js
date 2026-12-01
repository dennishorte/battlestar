Error.stackTraceLimit = 100
const t = require('../../testutil.js')
describe('Fight Club', () => {

  test('dogma', () => {
    const game = t.fixtureFirstPlayer({ expansions: ['base', 'usee'] })
    t.setBoard(game, {
      dennis: {
        red: ['Fight Club'],
        yellow: ['Canning', 'Agriculture'],
      },
      micah: {
        safe: ['Tools'],
      },
    })

    let request
    request = game.run()
    request = t.choose(game, 'Dogma.Fight Club')
    // The only secret is the whole safe, so it is transferred without asking.
    request = t.choose(game, 'yellow')

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        red: ['Fight Club'],
        yellow: {
          cards: ['Canning', 'Agriculture'],
          splay: 'up',
        },
        achievements: ['Tools'],
      },
    })
  })

})
