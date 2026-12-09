module.exports = {
  id: "overhaul-c001",
  name: "Overhaul",
  deck: "minorC",
  number: 1,
  type: "minor",
  cost: { wood: 1 },
  prereqs: { occupations: 2 },
  category: "Farm Planner",
  text: "Immediately raze all of your fences, add up to 3 fences from your supply, and rebuild them. (You do not lose any animals during this.)",
  onPlay(game, player) {
    // Hold pasture animals aside. They are not lost just because the fences come down.
    // If the new pastures are smaller, leftovers follow the normal housing rules.
    const savedAnimals = {}
    for (const pasture of player.farmyard.pastures) {
      if (pasture.animalType && pasture.animalCount > 0) {
        savedAnimals[pasture.animalType] = (savedAnimals[pasture.animalType] || 0) + pasture.animalCount
      }
    }

    // Wood palisades are fences too. They are not supply pieces, so they do not
    // come back as extra fence tokens.
    const razed = player.farmyard.fences.length
    const palisadesRazed = (player.farmyard.palisades || []).length
    player.farmyard.fences = []
    player.farmyard.palisades = []

    for (const row of player.farmyard.grid) {
      for (const space of row) {
        if (space.type !== 'pasture') {
          continue
        }
        space.type = 'empty'
        space.animal = null
        space.animalCount = 0
      }
    }
    player.farmyard.pastures = []
    player.syncPastureLinkedVirtualFields()

    game.log.add({
      template: '{player} razes {count} fences with {card}',
      args: { player, count: razed + palisadesRazed, card: this },
    })

    // Rebuild any legal layout using the razed fences (including palisades)
    // plus up to 3 more from the supply. Every one of those fences is free,
    // and no further fences can be bought.
    const supply = player.getFencesInSupply()
    const added = Math.min(3, Math.max(0, supply - razed))
    const allowance = razed + palisadesRazed + added
    // With a bare board, the smallest pasture takes 4 fences.
    if (allowance >= 4) {
      game.actions.buildFences(player, { free: true, extraFences: allowance })
    }

    if (Object.keys(savedAnimals).length > 0) {
      game.actions.handleAnimalPlacement(player, savedAnimals)
    }
  },
}
