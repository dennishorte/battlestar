Error.stackTraceLimit = 100
const t = require('../../testutil.js')
describe('Secret History', () => {

  test('dogma', () => {
    const game = t.fixtureFirstPlayer({ expansions: ['base', 'usee'] })
    t.setBoard(game, {
      dennis: {
        green: ['Secret History'],
        red: {
          cards: ['Coal', 'Industrialization'],
          splay: 'left',
        },
        purple: {
          cards: ['Astronomy', 'Monotheism'],
          splay: 'right',
        },
      },
      micah: {
        safe: ['Metalworking'],
      },
      achievements:['Mystery'],
    })

    let request
    request = game.run()
    request = t.choose(game, 'Dogma.Secret History')
    // The only secret is the whole safe, so it is transferred without asking.

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        green: ['Secret History'],
        red: {
          cards: ['Coal', 'Industrialization'],
          splay: 'right',
        },
        purple: {
          cards: ['Astronomy', 'Monotheism'],
          splay: 'right',
        },
        safe: ['Metalworking'],
      },
    })
  })

  test('dogma: claim achievement', () => {
    const game = t.fixtureFirstPlayer({ expansions: ['base', 'usee'] })
    t.setBoard(game, {
      dennis: {
        green: ['Secret History'],
        red: {
          cards: ['Coal', 'Industrialization'],
          splay: 'right',
        },
        purple: {
          cards: ['Astronomy', 'Monotheism'],
          splay: 'right',
        },
      },
      micah: {
        safe: ['Metalworking'],
      },
      achievements:['Mystery'],
    })

    let request
    request = game.run()
    request = t.choose(game, 'Dogma.Secret History')
    // The only secret is the whole safe, so it is transferred without asking.

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        green: ['Secret History'],
        red: {
          cards: ['Coal', 'Industrialization'],
          splay: 'right',
        },
        purple: {
          cards: ['Astronomy', 'Monotheism'],
          splay: 'right',
        },
        safe: ['Metalworking'],
        achievements: ['Mystery'],
      },
    })
  })

})
