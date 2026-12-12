const t = require('../../../testutil_v2.js')

describe('Sweep', () => {
  // Card text: "Each time before you use the action space card left of the
  // card that has been most recently placed on a round space, you get 2 clay."
  //
  // Round cards are stacked in columns on the board:
  //   R1 | R2 R5 R8  R10 R12 R14
  //      | R3 R6 R9  R11 R13
  //      | R4 R7
  // "Left" is the round card in the same row of the column to the left.
  // The card is 1+ players.

  test('using the card beside the newest round card gives 2 clay', () => {
    // Round 2 was just placed, in the top slot. Round 1 sits directly to its left.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Grain Utilization', 'Sheep Market'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Grain Utilization')

    t.testBoard(game, {
      dennis: {
        clay: 2,
        occupations: ['sweep-b120'],
      },
    })
  })

  test('the card in the left slot follows whichever card was placed there', () => {
    // Same geometry as above, but Sheep Market is on round space 1.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Sheep Market', 'Grain Utilization'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Sheep Market')

    t.testBoard(game, {
      dennis: {
        clay: 2,
        animals: { sheep: 1 },
        pet: 'sheep',
        occupations: ['sweep-b120'],
      },
    })
  })

  test('a new column pays for the card beside it, not the previous round', () => {
    // Round 5 (Western Quarry) is the top of the next column, beside round 2.
    // Round 4 is below round 2, not to the left of round 5.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: [
        'Grain Utilization', 'Sheep Market', 'Fencing', 'Major Improvement',
        'Western Quarry',
      ],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Sheep Market')

    t.testBoard(game, {
      dennis: {
        clay: 2,
        animals: { sheep: 1 },
        pet: 'sheep',
        occupations: ['sweep-b120'],
      },
    })
  })

  test('the previous round does not pay when it is below the card to the left', () => {
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: [
        'Grain Utilization', 'Sheep Market', 'Fencing', 'Major Improvement',
        'Western Quarry',
      ],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    // Major Improvement is round 4. Nothing was just placed to its right.
    t.choose(game, 'Major Improvement')

    t.testBoard(game, {
      dennis: {
        clay: 0,
        occupations: ['sweep-b120'],
      },
    })
  })

  test('a card in the middle of a column pays for the card beside it', () => {
    // Round 6 is the middle slot. Round 3 sits to its left. Round 5 is above it.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: [
        'Grain Utilization', 'Fencing', 'Sheep Market', 'Major Improvement',
        'Western Quarry', 'Basic Wish for Children',
      ],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Sheep Market')

    t.testBoard(game, {
      dennis: {
        clay: 2,
        animals: { sheep: 1 },
        pet: 'sheep',
        occupations: ['sweep-b120'],
      },
    })
  })

  test('the card above the newest one does not pay', () => {
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: [
        'Grain Utilization', 'Fencing', 'Sheep Market', 'Major Improvement',
        'Western Quarry', 'Basic Wish for Children',
      ],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Western Quarry')

    t.testBoard(game, {
      dennis: {
        stone: 1,
        clay: 0,
        occupations: ['sweep-b120'],
      },
    })
  })

  test('a shorter column pays for the card beside its top, skipping the round before', () => {
    // Stage 4 has two slots. Round 10 is the top, beside round 8.
    // Round 9 is below round 8, not left of round 10.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Vegetable Seeds', 'Pig Market', 'Cattle Market'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Vegetable Seeds')

    t.testBoard(game, {
      dennis: {
        vegetables: 1,
        clay: 2,
        occupations: ['sweep-b120'],
      },
    })
  })

  test('the round before a new short column does not pay', () => {
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Vegetable Seeds', 'Pig Market', 'Cattle Market'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Pig Market')

    t.testBoard(game, {
      dennis: {
        animals: { boar: 1 },
        pet: 'boar',
        clay: 0,
        occupations: ['sweep-b120'],
      },
    })
  })

  test('a middle card in the first round column has no round card to its left', () => {
    // Round 3 sits beside the Clay Pit and Forest, not beside round 2.
    // Round 2 is above it.
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Grain Utilization', 'Sheep Market', 'Fencing'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Sheep Market')

    t.testBoard(game, {
      dennis: {
        clay: 0,
        animals: { sheep: 1 },
        pet: 'sheep',
        occupations: ['sweep-b120'],
      },
    })
  })

  test('does not trigger on base actions', () => {
    const game = t.fixture({ numPlayers: 2 })
    t.setBoard(game, {
      actionSpaces: ['Grain Utilization', 'Sheep Market'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['sweep-b120'],
      },
    })
    game.run()

    t.choose(game, 'Day Laborer')

    t.testBoard(game, {
      dennis: {
        food: 2,
        clay: 0,
        occupations: ['sweep-b120'],
      },
    })
  })
})
