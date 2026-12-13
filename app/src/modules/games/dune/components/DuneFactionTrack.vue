<template>
  <div class="faction-tracks">
    <div class="section-header">Factions</div>
    <table class="track-table">
      <thead>
        <tr>
          <th/>
          <th v-for="player in players"
              :key="player.name"
              :style="{ 'border-bottom-color': player.color }"
              class="player-col"
              :class="{ 'is-viewer': player.name === actor.name }">
            {{ player.name }}
          </th>
          <th class="alliance-col">Alliance</th>
          <th class="bonus-col">4 Bonus</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="faction in factions"
            :key="faction.id"
            class="faction-row"
            :class="{ clickable: clickableFactionIds.has(faction.id) }"
            @click="clickFaction(faction.id)">
          <td class="faction-label" :class="`label-${faction.id}`">
            <DuneFactionIcon :faction="faction.id" size="1em" />
            {{ faction.short }}
          </td>
          <td v-for="player in players"
              :key="player.name"
              class="influence-cell"
              :class="{ 'is-viewer': player.name === actor.name }">
            <span class="influence-slot">
              <span class="influence-val"
                    :class="levelClass(player.getInfluence(faction.id))">
                {{ player.getInfluence(faction.id) }}
              </span>
              <span v-if="hasSnooper(player.name, faction.id)"
                    class="snooper"
                    :title="`Snooper at 2 Influence with the ${faction.name}. Reaching it moves this token onto Tessia's next reward.`">*</span>
            </span>
          </td>
          <td class="alliance-cell">
            <span v-if="game.state.alliances[faction.id]" class="alliance-name">
              {{ game.state.alliances[faction.id] }}
            </span>
            <span v-else class="alliance-empty">—</span>
          </td>
          <td class="bonus-cell">{{ faction.bonus }}</td>
        </tr>
      </tbody>
    </table>
    <div class="track-footnote">
      2 = +1 VP · 4 = alliance + bonus
      <span v-if="anySnoopers"> · * = Snooper waiting at 2</span>
    </div>
  </div>
</template>


<script>
import DuneFactionIcon from './DuneFactionIcon.vue'

export default {
  name: 'DuneFactionTrack',

  components: {
    DuneFactionIcon,
  },

  inject: ['actor', 'bus', 'game'],

  data() {
    return {
      factions: [
        { id: 'emperor', short: 'Emp', name: 'Emperor', bonus: 'Spy' },
        { id: 'guild', short: 'Guild', name: 'Spacing Guild', bonus: '3 sol' },
        { id: 'bene-gesserit', short: 'BG', name: 'Bene Gesserit', bonus: 'Intrigue' },
        { id: 'fremen', short: 'Fremen', name: 'Fremen', bonus: 'Water' },
      ],
    }
  },

  computed: {
    players() {
      const allPlayers = this.game.players.all()
      if (!allPlayers.length) {
        return []
      }
      const firstIdx = this.game.state.firstPlayerIndex || 0
      const firstPlayer = allPlayers[firstIdx] || allPlayers[0]
      return this.game.players.startingWith(firstPlayer)
    },

    factionChoiceRequest() {
      if (!this.game?.players) {
        return null
      }
      const owner = this.game.players.byName(this.actor.name)
      const request = this.game.getWaiting(owner)
      if (!request?.choices?.some(c => c && c.kind === 'faction')) {
        return null
      }
      return request
    },

    anySnoopers() {
      const snoopers = this.game.state.snoopers || {}
      return Object.values(snoopers).some(board => board?.tracks?.length)
    },

    clickableFactionIds() {
      const ids = new Set()
      if (!this.factionChoiceRequest) {
        return ids
      }
      for (const choice of this.factionChoiceRequest.choices) {
        if (choice?.kind !== 'faction') {
          continue
        }
        const raw = choice.id || ''
        const factionId = raw.startsWith('lose-') ? raw.slice('lose-'.length) : raw
        if (this.factions.some(f => f.id === factionId)) {
          ids.add(factionId)
        }
      }
      return ids
    },
  },

  methods: {
    hasSnooper(playerName, factionId) {
      const tracks = this.game.state.snoopers?.[playerName]?.tracks
      return Array.isArray(tracks) && tracks.includes(factionId)
    },

    clickFaction(factionId) {
      if (!this.clickableFactionIds.has(factionId)) {
        return
      }
      const choice = this.factionChoiceRequest.choices.find(c => {
        if (c?.kind !== 'faction') {
          return false
        }
        const raw = c.id || ''
        const id = raw.startsWith('lose-') ? raw.slice('lose-'.length) : raw
        return id === factionId
      })
      if (!choice) {
        return
      }
      const owner = this.game.players.byName(this.actor.name)
      this.bus.emit('user-select-option', {
        actor: owner,
        optionName: (choice.title || choice.id).toLowerCase(),
      })
      this.$nextTick(() => {
        this.bus.emit('click-choose-selected-option')
      })
    },

    levelClass(level) {
      if (level >= 4) {
        return 'level-alliance'
      }
      if (level >= 2) {
        return 'level-vp'
      }
      return ''
    },
  },
}
</script>


<style scoped>
.faction-tracks {
  margin: .5em 0;
  padding: .5em;
  border: 1px solid #d4c8a8;
  border-radius: .3em;
  background-color: white;
}

.section-header {
  font-weight: 600;
  font-size: .9em;
  color: #8b6914;
  margin-bottom: .3em;
}

.track-table {
  width: 100%;
  border-collapse: collapse;
  font-size: .85em;
}

.track-table th {
  font-weight: 600;
  padding: .15em .3em;
  text-align: center;
  font-size: .85em;
  color: #4a3a20;
}

.player-col {
  border-bottom: 3px solid transparent;
}

.player-col.is-viewer {
  font-weight: 700;
}

.alliance-col {
  color: #8a7a68;
  font-weight: 400;
  font-size: .8em;
}

.faction-row.clickable {
  cursor: pointer;
}

.faction-row.clickable:hover {
  background-color: #efe4c8;
}

.faction-label {
  display: flex;
  align-items: center;
  gap: .25em;
  font-weight: 600;
  padding: .2em .3em;
  font-size: .85em;
  white-space: nowrap;
}

.label-emperor { color: #d03030; }
.label-guild { color: #c07020; }
.label-bene-gesserit { color: #8855cc; }
.label-fremen { color: #3088cc; }

.influence-cell {
  text-align: center;
  padding: .15em .2em;
}

.influence-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .2em;
}

.snooper {
  color: #0e6b62;
  font-weight: 700;
  font-size: .85em;
  line-height: 1;
}

.influence-val {
  display: inline-block;
  width: 1.5em;
  height: 1.5em;
  line-height: 1.5em;
  text-align: center;
  border-radius: .2em;
  font-weight: 700;
  color: #6a5a48;
  background-color: #f5f0e8;
}

.influence-val.level-vp {
  background-color: #e8dcc0;
  color: #6a5010;
}

.influence-val.level-alliance {
  background-color: #8b6914;
  color: white;
}

.influence-cell.is-viewer .influence-val {
  font-weight: 900;
}

.alliance-cell {
  text-align: center;
  padding: .15em .2em;
  font-size: .85em;
}

.alliance-name {
  color: #8b6914;
  font-weight: 600;
}

.alliance-empty {
  color: #ccc;
}

.bonus-col {
  color: #8a7a68;
  font-weight: 400;
  font-size: .8em;
}

.bonus-cell {
  font-size: .75em;
  color: #8a7a68;
  padding: .15em .3em;
  text-align: center;
}

.track-footnote {
  font-size: .7em;
  color: #8a7a68;
  margin-top: .2em;
}
</style>
