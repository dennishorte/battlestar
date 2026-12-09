const t = require('../../../testutil_v2.js')

function playOverhaul(wood, farmyard) {
  const game = t.fixture({ cardSets: ['minorImprovementC', 'occupationA', 'test'] })
  t.setBoard(game, {
    firstPlayer: 'dennis',
    dennis: {
      wood,
      hand: ['overhaul-c001'],
      occupations: ['test-occupation-1', 'test-occupation-2'],
      farmyard,
    },
    actionSpaces: ['Major Improvement'],
  })
  game.run()
  t.choose(game, 'Major Improvement')
  t.choose(game, 'Minor Improvement.Overhaul')
  return game
}

const played = {
  minorImprovements: ['overhaul-c001'],
  occupations: ['test-occupation-1', 'test-occupation-2'],
}

describe('Overhaul', () => {
  test('rearranges fences for free and can add up to 3 more', () => {
    // One space is 4 fences. Two adjacent spaces are 6. 4 razed + 2 new is within +3.
    const game = playOverhaul(5, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }] },
      ],
    })

    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }] })
    t.choose(game, 'Done building fences')

    t.testBoard(game, {
      dennis: {
        wood: 4, // 5 - 1 card cost; fences are free
        ...played,
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }] }],
        },
      },
      currentPlayer: 'micah',
    })
    expect(game.players.byName('dennis').getFencesInSupply()).toBe(15 - 6)
  })

  test('rebuilds existing fences with no wood left after the card cost', () => {
    const game = playOverhaul(1, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }] },
      ],
    })

    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 0 }] })
    t.choose(game, 'Done building fences')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        ...played,
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }] }],
        },
      },
    })
  })

  test('refuses a layout that needs more than the razed fences plus 3', () => {
    // 4 razed + 3 = 7. Three spaces in a row need 8 fences.
    const game = playOverhaul(10, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }] },
      ],
    })

    t.action(game, 'build-pasture', {
      spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }],
    })

    t.testBoard(game, {
      dennis: {
        wood: 9,
        ...played,
        farmyard: {
          pastures: [],
        },
      },
      currentPlayer: 'micah',
    })
    expect(game.players.byName('dennis').getFenceCount()).toBe(0)
  })

  test('can put some razed fences back in the supply', () => {
    const game = playOverhaul(4, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }] },
      ],
    })

    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 0 }] })
    t.choose(game, 'Done building fences')

    t.testBoard(game, {
      dennis: {
        wood: 3,
        ...played,
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }] }],
        },
      },
    })
    // 6 fences came down; 4 went back up.
    expect(game.players.byName('dennis').getFencesInSupply()).toBe(11)
  })

  test('keeps animals and stables through the rebuild', () => {
    const game = playOverhaul(6, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }], sheep: 2 },
        { spaces: [{ row: 2, col: 1 }], boar: 1 },
      ],
      stables: [{ row: 2, col: 0 }],
    })

    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 0 }] })
    t.choose(game, 'Build another pasture')
    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 1 }] })
    t.choose(game, 'Done building fences')

    t.testBoard(game, {
      dennis: {
        wood: 5,
        animals: { sheep: 2, boar: 1 },
        ...played,
        farmyard: {
          pastures: [
            { spaces: [{ row: 2, col: 0 }], sheep: 2 },
            { spaces: [{ row: 2, col: 1 }], boar: 1 },
          ],
          stables: [{ row: 2, col: 0 }],
        },
      },
    })
  })

  test('animals that no longer fit are released', () => {
    // Two spaces hold 4 sheep. One space holds 2, and the house holds 1 more.
    const game = playOverhaul(3, {
      pastures: [
        { spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }], sheep: 4 },
      ],
    })

    t.action(game, 'build-pasture', { spaces: [{ row: 2, col: 0 }] })
    t.choose(game, 'Done building fences')
    t.choose(game, 'Release')

    t.testBoard(game, {
      dennis: {
        wood: 2,
        animals: { sheep: 3 },
        pet: 'sheep',
        ...played,
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }], sheep: 2 }],
        },
      },
    })
  })

  test('razes wood palisades and counts them in the free rebuild', () => {
    const game = t.fixture({ cardSets: ['minorImprovementC', 'occupationA', 'test'] })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      dennis: {
        wood: 5,
        hand: ['overhaul-c001'],
        occupations: ['test-occupation-1', 'test-occupation-2'],
        farmyard: {
          pastures: [
            { spaces: [{ row: 2, col: 0 }] },
          ],
        },
      },
      actionSpaces: ['Major Improvement'],
    })
    game.testSetBreakpoint('replenish-complete', (game) => {
      game.players.byName('dennis').farmyard.palisades.push({
        row1: 2, col1: 0, row2: -1, col2: 0, edge: 'bottom',
      })
    })
    game.run()
    t.choose(game, 'Major Improvement')
    t.choose(game, 'Minor Improvement.Overhaul')

    // 4 supply fences + 1 palisade + up to 3 = 8. Three spaces need 8.
    t.action(game, 'build-pasture', {
      spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }],
    })

    const dennis = game.players.byName('dennis')
    expect(dennis.farmyard.palisades).toEqual([])
    expect(dennis.getFenceCount()).toBe(8)
    t.testBoard(game, {
      dennis: {
        wood: 4,
        ...played,
        farmyard: {
          pastures: [{ spaces: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }] }],
        },
      },
      currentPlayer: 'micah',
    })
  })

  test('does nothing but pay the cost when there are no fences to rebuild', () => {
    const game = playOverhaul(5, {})

    t.testBoard(game, {
      dennis: {
        wood: 4,
        ...played,
      },
      currentPlayer: 'micah',
    })
  })
})
