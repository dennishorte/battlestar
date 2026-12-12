const t = require('../../../testutil_v2.js')

describe('Wholesaler', () => {
  // Place 1 vegetable, 1 wild boar, 1 stone, and 1 cattle on this card.
  // The first time you use the round 8–11 space that already gives that good,
  // you get one extra of the same good. The spaces are shuffled within their
  // stages, so the good follows the card, not the round number.

  function startWithWholesaler(extra = {}) {
    const game = t.fixture({ numPlayers: 3 })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      actionSpaces: extra.actionSpaces,
      dennis: {
        hand: ['wholesaler-b137'],
        ...(extra.dennis || {}),
      },
    })
    game.run()

    t.choose(game, 'Lessons A')
    t.choose(game, 'Wholesaler')
    t.choose(game, 'Forest')
    t.choose(game, 'Clay Pit')
    return game
  }

  const pasture = [{ spaces: [{ row: 2, col: 0 }] }]

  test('Vegetable Seeds gives an extra vegetable even when it is not on round 8', () => {
    // Stage 3 is listed pig-then-vegetable, so Vegetable Seeds is round 9.
    const game = startWithWholesaler({
      actionSpaces: ['Pig Market', 'Vegetable Seeds'],
    })

    t.choose(game, 'Vegetable Seeds')

    t.testBoard(game, {
      dennis: {
        vegetables: 2,
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['boar', 'stone', 'cattle'])
  })

  test('Pig Market gives an extra wild boar even when it is on round 8', () => {
    const game = startWithWholesaler({
      actionSpaces: [{ ref: 'Pig Market', accumulated: 1 }, 'Vegetable Seeds'],
      dennis: {
        farmyard: { pastures: pasture },
      },
    })

    t.choose(game, 'Pig Market')

    t.testBoard(game, {
      dennis: {
        vegetables: 0,
        pet: null,
        animals: { boar: 2 },
        occupations: ['wholesaler-b137'],
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }], boar: 2 }],
        },
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['vegetables', 'stone', 'cattle'])
  })

  test('the extra boar is still received when only the pet slot is free', () => {
    const game = startWithWholesaler({
      actionSpaces: [{ ref: 'Pig Market', accumulated: 1 }, 'Vegetable Seeds'],
    })

    t.choose(game, 'Pig Market')
    // Market boar takes the pet slot. The extra boar still arrives and is released.
    t.action(game, 'animal-placement', {
      placements: [],
      overflow: { release: { boar: 1 } },
    })

    t.testBoard(game, {
      dennis: {
        pet: 'boar',
        animals: { boar: 1 },
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['vegetables', 'stone', 'cattle'])
  })

  test('Cattle Market gives an extra cattle even when it is on round 10', () => {
    const game = startWithWholesaler({
      actionSpaces: [{ ref: 'Cattle Market', accumulated: 1 }, 'Eastern Quarry'],
      dennis: {
        farmyard: { pastures: pasture },
      },
    })

    t.choose(game, 'Cattle Market')

    t.testBoard(game, {
      dennis: {
        stone: 0,
        pet: null,
        animals: { cattle: 2 },
        occupations: ['wholesaler-b137'],
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }], cattle: 2 }],
        },
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['vegetables', 'boar', 'stone'])
  })

  test('Eastern Quarry gives an extra stone even when it is on round 11', () => {
    const game = startWithWholesaler({
      actionSpaces: ['Cattle Market', { ref: 'Eastern Quarry', accumulated: 1 }],
    })

    t.choose(game, 'Eastern Quarry')

    t.testBoard(game, {
      dennis: {
        stone: 2,
        animals: { cattle: 0 },
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['vegetables', 'boar', 'cattle'])
  })

  test('using the same space again does not give another vegetable', () => {
    const game = startWithWholesaler({
      actionSpaces: ['Vegetable Seeds'],
    })

    t.choose(game, 'Vegetable Seeds')
    t.choose(game, 'Reed Bank')
    t.choose(game, 'Fishing')

    // Next round. The vegetable is already off the card.
    t.choose(game, 'Vegetable Seeds')

    t.testBoard(game, {
      dennis: {
        vegetables: 3,
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(['boar', 'stone', 'cattle'])
  })

  test('Western Quarry does not give the stone', () => {
    const game = startWithWholesaler({
      actionSpaces: [
        { ref: 'Western Quarry', accumulated: 1 },
        { ref: 'Eastern Quarry', accumulated: 1 },
      ],
    })

    t.choose(game, 'Western Quarry')

    t.testBoard(game, {
      dennis: {
        stone: 1,
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(
      ['vegetables', 'boar', 'stone', 'cattle']
    )
  })

  test('does not trigger on action spaces outside rounds 8 to 11', () => {
    const game = startWithWholesaler({
      actionSpaces: ['Sheep Market', 'Vegetable Seeds'],
    })

    t.choose(game, 'Sheep Market')

    t.testBoard(game, {
      dennis: {
        animals: { sheep: 1 },
        pet: 'sheep',
        occupations: ['wholesaler-b137'],
      },
    })
    expect(game.cardState('wholesaler-b137').goods).toEqual(
      ['vegetables', 'boar', 'stone', 'cattle']
    )
  })
})
