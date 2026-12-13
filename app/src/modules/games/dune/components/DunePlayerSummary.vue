<template>
  <div class="player-summary">
    <div class="stats-grid" :style="gridStyle">
      <div class="stat-label corner" />
      <div v-for="entry in entries"
           :key="`hdr-${entry.name}`"
           class="player-header clickable"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer }"
           :style="{ borderTopColor: entry.color, '--viewer-tint': viewerTint(entry.color) }"
           :title="`View ${entry.name}'s tableau`"
           @click="openTableau(entry.player)">
        <span class="player-name" :style="{ backgroundColor: nameShade(entry.color) }">{{ entry.name }}</span>
        <span class="first-player" v-if="entry.isFirstPlayer" title="First Player">1st</span>
      </div>

      <div class="stat-label">VP</div>
      <div v-for="entry in entries"
           :key="`vp-${entry.name}`"
           class="stat-cell vp-cell clickable"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }"
           title="View VP breakdown"
           @click="openVpBreakdown(entry.player)">
        {{ entry.vp }}
      </div>

      <div class="stat-label">Leadr</div>
      <div v-for="entry in entries"
           :key="`ldr-${entry.name}`"
           class="stat-cell leader-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <DuneOptionChip v-if="entry.leader"
                        :name="entry.leader.name"
                        :leader="entry.leader"
                        :feyd-position="entry.feydPosition"
                        :jessica-flipped="entry.jessicaFlipped"
                        :snoopers="entry.snoopers"
                        class="leader-chip" />
        <span v-else class="dim">—</span>
      </div>

      <div class="stat-label">Agnts</div>
      <div v-for="entry in entries"
           :key="`agt-${entry.name}`"
           class="stat-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.agentsAvailable }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        {{ entry.agentsAvailable }}/{{ entry.agentsTotal }}
      </div>

      <div class="stat-label">Icons</div>
      <div v-for="entry in entries"
           :key="`icn-${entry.name}`"
           class="stat-cell icons-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.icons.length }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <template v-if="entry.icons.length">
          <span v-for="(icon, idx) in entry.icons"
                :key="idx"
                class="battle-icon"
                :class="{ 'objective-icon': icon.kind === 'objective' }"
                :title="icon.title">{{ icon.label }}</span>
        </template>
        <span v-else>—</span>
      </div>

      <div class="stat-label">Sol</div>
      <div v-for="entry in entries"
           :key="`sol-${entry.name}`"
           class="stat-cell resource-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.solari }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <DuneResourceIcon type="solari" />
        <span>{{ entry.solari }}</span>
      </div>

      <div class="stat-label">Spice</div>
      <div v-for="entry in entries"
           :key="`spi-${entry.name}`"
           class="stat-cell resource-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.spice }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <DuneResourceIcon type="spice" />
        <span>{{ entry.spice }}</span>
      </div>

      <div class="stat-label">Water</div>
      <div v-for="entry in entries"
           :key="`wat-${entry.name}`"
           class="stat-cell resource-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.water }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <DuneResourceIcon type="water" />
        <span>{{ entry.water }}</span>
      </div>

      <div class="stat-label">Spies</div>
      <div v-for="entry in entries"
           :key="`spy-${entry.name}`"
           class="stat-cell resource-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.spiesInSupply }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }">
        <DuneAgentIcon type="spy" />
        <span>{{ entry.spiesInSupply }}</span>
      </div>

      <div class="stat-label">Intg</div>
      <div v-for="entry in entries"
           :key="`int-${entry.name}`"
           class="stat-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.intrigueCount, clickable: entry.isViewer, 'high-intrigue': entry.intrigueCount >= 4 }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }"
           :title="entry.isViewer ? 'View intrigue cards' : ''"
           @click="entry.isViewer && openIntrigue(entry.player)">
        {{ entry.intrigueCount }}
      </div>

      <template v-if="useRiseOfIx">
        <div class="stat-label" title="Negotiators on the Ix banner">Neg</div>
        <div v-for="entry in entries"
             :key="`neg-${entry.name}`"
             class="stat-cell"
             :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.negotiators }"
             :style="{ '--viewer-tint': viewerTint(entry.color) }"
             title="Negotiators on the Ix banner">
          {{ entry.negotiators }}
        </div>
      </template>

      <div class="stat-label">Cntrx</div>
      <div v-for="entry in entries"
           :key="`con-${entry.name}`"
           class="stat-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.contractsUnfinished, clickable: true }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }"
           :title="`${entry.contractsUnfinished} unfinished of ${entry.contractsTotal} contracts`"
           @click="openContracts(entry.player)">
        {{ entry.contractsUnfinished }}/{{ entry.contractsTotal }}
      </div>

      <div class="stat-label">HC</div>
      <div v-for="entry in entries"
           :key="`hc-${entry.name}`"
           class="stat-cell"
           :class="{ 'is-current': entry.isCurrent, 'is-viewer': entry.isViewer, dim: !entry.hasHighCouncil }"
           :style="{ '--viewer-tint': viewerTint(entry.color) }"
           :title="entry.hasHighCouncil ? 'Has High Council seat' : 'No High Council seat'">
        {{ entry.hasHighCouncil ? '✓' : '—' }}
      </div>
    </div>

    <div class="viewer-cards" v-if="viewer">
      <div class="cards-section" v-if="viewerTech.length">
        <div class="section-label">Tech</div>
        <div v-for="tile in viewerTech"
             :key="tile.id"
             class="owned-tech"
             :class="{ flipped: tile.flipped }">
          <div v-if="tile.flipped" class="flipped-note">Face down this round</div>
          <DuneCard :card="tile.card" />
        </div>
      </div>
      <div class="cards-section">
        <div class="section-label">
          <span>Contracts</span>
          <span class="completed-count">completed: {{ viewerContractsCompleted }}</span>
        </div>
        <DuneCard v-for="card in viewerContracts" :key="card.id" :card="card" />
        <div v-if="!viewerContracts.length" class="section-empty">none</div>
      </div>
      <div class="cards-section">
        <div class="section-label">Intrigue</div>
        <DuneCard v-for="card in viewerIntrigue" :key="card.id" :card="card" />
        <div v-if="!viewerIntrigue.length" class="section-empty">none</div>
      </div>
    </div>
  </div>
</template>


<script>
import DuneAgentIcon from './DuneAgentIcon.vue'
import DuneCard from './DuneCard.vue'
import DuneOptionChip from './DuneOptionChip.vue'
import DuneResourceIcon from './DuneResourceIcon.vue'

const BATTLE_ICON_LABELS = {
  'desert-mouse': '\u{1F42D}',
  crysknife: '\u{1F5E1}',
  ornithopter: '\u{1F985}',
  wild: '★',
}

export default {
  name: 'DunePlayerSummary',

  components: { DuneAgentIcon, DuneCard, DuneOptionChip, DuneResourceIcon },

  inject: ['actor', 'game', 'ui'],

  computed: {
    useRiseOfIx() {
      return !!this.game.settings?.useRiseOfIx
    },

    orderedPlayers() {
      const allPlayers = this.game.players.all()
      if (!allPlayers.length) {
        return []
      }
      const firstIdx = this.game.state.firstPlayerIndex || 0
      const firstPlayer = allPlayers[firstIdx] || allPlayers[0]
      return this.game.players.startingWith(firstPlayer)
    },

    activeName() {
      return this.game.state.phase === 'player-turns'
        ? this.game.state.currentTurnPlayer
        : null
    },

    firstPlayerName() {
      const allPlayers = this.game.players.all()
      const firstIdx = this.game.state.firstPlayerIndex || 0
      return allPlayers[firstIdx]?.name || null
    },

    gridStyle() {
      return {
        gridTemplateColumns: `auto repeat(${this.orderedPlayers.length}, minmax(0, 1fr))`,
      }
    },

    entries() {
      return this.orderedPlayers.map(player => {
        const flipped = new Set(this.game.state.conflict?.flippedCardIds?.[player.name] || [])
        const objective = this.game.state.objectives?.[player.name] || null
        const wonCards = this.game.state.conflict?.wonCards?.[player.name] || []
        const icons = []
        if (objective && !flipped.has(objective.id)) {
          icons.push({
            kind: 'objective',
            label: BATTLE_ICON_LABELS[objective.battleIcon] || objective.battleIcon,
            title: `Objective: ${objective.name}`,
          })
        }
        for (const c of wonCards) {
          if (!flipped.has(c.id)) {
            icons.push({
              kind: 'won',
              label: BATTLE_ICON_LABELS[c.battleIcon] || c.battleIcon,
              title: `Won Conflict: ${c.name}`,
            })
          }
        }
        return {
          name: player.name,
          player,
          color: player.color,
          isViewer: player.name === this.actor.name,
          isCurrent: player.name === this.activeName,
          isFirstPlayer: player.name === this.firstPlayerName,
          vp: player.vp,
          solari: player.solari,
          spice: player.spice,
          water: player.water,
          agentsAvailable: player.availableAgents,
          agentsTotal: player.getCounter('agents') + player.getCounter('hasSwordmaster'),
          spiesInSupply: player.spiesInSupply,
          intrigueCount: this.zoneCount(player.name, 'intrigue'),
          negotiators: player.negotiators || 0,
          contractsUnfinished: this.zoneCount(player.name, 'contracts'),
          contractsTotal: this.zoneCount(player.name, 'contracts') + this.zoneCount(player.name, 'contractsCompleted'),
          hasHighCouncil: !!player.hasHighCouncil,
          leader: this.game.state.leaders?.[player.name] || null,
          feydPosition: this.game.state.feydTrack?.[player.name] || null,
          jessicaFlipped: this.game.state.jessicaFlipped?.[player.name] || false,
          snoopers: this.game.state.snoopers?.[player.name] || null,
          icons,
        }
      })
    },

    viewer() {
      return this.game.players.byName(this.actor.name) || null
    },

    viewerTech() {
      if (!this.viewer || !this.useRiseOfIx) {
        return []
      }
      const flipped = this.game.state.flippedTech || {}
      return (this.game.state.ownedTech?.[this.viewer.name] || []).map(card => ({
        id: card.id,
        card,
        flipped: !!flipped[card.id],
      }))
    },

    viewerContracts() {
      if (!this.viewer) {
        return []
      }
      return this.game.zones.byId(`${this.viewer.name}.contracts`).cardlist()
        .sort((l, r) => l.name.localeCompare(r.name))
    },

    viewerContractsCompleted() {
      if (!this.viewer) {
        return 0
      }
      return this.game.zones.byId(`${this.viewer.name}.contractsCompleted`).cardlist().length
    },

    viewerIntrigue() {
      if (!this.viewer) {
        return []
      }
      return this.game.zones.byId(`${this.viewer.name}.intrigue`).cardlist()
        .sort((l, r) => l.name.localeCompare(r.name))
    },
  },

  methods: {
    zoneCount(playerName, zoneName) {
      return this.game.zones.byId(`${playerName}.${zoneName}`).cardlist().length
    },

    openTableau(player) {
      this.ui.modals.tableau = { player }
      this.$modal('dune-tableau-modal').show()
    },

    openVpBreakdown(player) {
      this.ui.modals.vpBreakdown = { player }
      this.$modal('dune-vp-breakdown-modal').show()
    },

    openIntrigue(player) {
      const cards = this.game.zones.byId(`${player.name}.intrigue`).cardlist()
        .sort((l, r) => l.name.localeCompare(r.name))
      this.ui.modals.cardList = {
        title: `${player.name} — Intrigue`,
        cards,
      }
      this.$modal('dune-card-list-modal').show()
    },

    nameShade(color) {
      return color ? `color-mix(in srgb, ${color} 22%, white)` : 'transparent'
    },

    viewerTint(color) {
      return color ? `color-mix(in srgb, ${color} 16%, white)` : '#f8f2e5'
    },

    openContracts(player) {
      const cards = this.game.zones.byId(`${player.name}.contracts`).cardlist()
        .sort((l, r) => l.name.localeCompare(r.name))
      this.ui.modals.cardList = {
        title: `${player.name} — Contracts`,
        cards,
      }
      this.$modal('dune-card-list-modal').show()
    },
  },
}
</script>


<style scoped>
.player-summary {
  display: flex;
  flex-direction: column;
  gap: .5em;
}

.stats-grid {
  display: grid;
  row-gap: 1px;
  column-gap: 1px;
  background-color: #e0d8c8;
  border: 1px solid #d4c8a8;
  border-radius: .3em;
  overflow: hidden;
  background-color: white;
}

.stat-label {
  background-color: #f5f0e8;
  font-size: .7em;
  text-transform: uppercase;
  letter-spacing: .03em;
  color: #8a7a68;
  padding: .25em .4em;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.stat-label.corner {
  background-color: #f5f0e8;
}

.player-header {
  background-color: #faf8f4;
  border-top: 3px solid #d4c8a8;
  padding: .3em .35em;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: .15em;
  font-weight: 600;
  font-size: .85em;
  color: #2c2416;
  min-width: 0;
}

.player-header.clickable {
  cursor: pointer;
}

.player-header.clickable:hover {
  background-color: #f0e8d6;
}

.player-header.is-current {
  background-color: #f5edd6;
}

.player-header.is-viewer:not(.is-current) {
  background-color: var(--viewer-tint);
}

.player-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
  padding: .1em .4em;
  border-radius: .2em;
}

.first-player {
  background-color: #8b6914;
  color: white;
  padding: 0 .3em;
  border-radius: .2em;
  font-size: .7em;
  font-weight: 600;
}

.stat-cell {
  background-color: #faf8f4;
  padding: .2em .35em;
  font-size: .85em;
  color: #4a3a20;
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stat-cell.is-current {
  background-color: #f5edd6;
}

.stat-cell.is-viewer {
  font-weight: 700;
}

.stat-cell.is-viewer:not(.is-current):not(.high-intrigue) {
  background-color: var(--viewer-tint);
}

.stat-cell.dim {
  color: #b0a088;
}

.stat-cell.high-intrigue {
  background-color: #6a3d8a;
  color: white;
  font-weight: 700;
}

.stat-cell.high-intrigue.is-current,
.stat-cell.high-intrigue.clickable:hover {
  background-color: #7d4aa0;
}

.stat-cell.clickable {
  cursor: pointer;
}

.stat-cell.clickable:not(.high-intrigue):hover {
  background-color: #f0e8d6;
}

.vp-cell {
  font-weight: bold;
  color: #8b6914;
}

.vp-cell.is-viewer {
  font-weight: 900;
}

.resource-cell {
  gap: .25em;
}

.resource-cell.dim :deep(.resource-icon),
.resource-cell.dim :deep(.dune-agent-icon) {
  opacity: .35;
}

.leader-cell {
  padding: .15em .15em;
  min-width: 0;
  overflow: hidden;
}

.leader-cell :deep(.dune-chip) {
  padding: .1em .3em;
  font-size: .75em;
  border-radius: .2em;
  max-width: 100%;
}

.leader-cell :deep(.chip-main) {
  min-width: 0;
}

.leader-cell :deep(.chip-subtitle) {
  white-space: normal;
}

.leader-cell :deep(.chip-name) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.leader-cell.is-viewer :deep(.chip-name) {
  font-weight: 700;
}

.icons-cell {
  gap: .15em;
  flex-wrap: wrap;
}

.battle-icon {
  font-size: 1em;
  line-height: 1;
}

.battle-icon.objective-icon {
  opacity: 1;
}

.viewer-cards {
  display: flex;
  flex-direction: column;
  gap: .4em;
}

.cards-section {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px solid #d4c8a8;
  border-radius: .3em;
  background-color: white;
  padding: 0 .3em .3em;
}

.section-label {
  font-size: .75em;
  text-transform: uppercase;
  color: #8a7a68;
  padding: .25em .2em .1em;
  font-weight: 600;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: .5em;
}

.completed-count {
  text-transform: none;
  font-weight: 500;
  font-style: italic;
  letter-spacing: 0;
}

.section-empty {
  font-size: .85em;
  color: #8a7a68;
  font-style: italic;
  padding: .1em .2em .15em;
}

.owned-tech.flipped :deep(.dune-card) {
  opacity: .55;
}

.flipped-note {
  font-size: .68em;
  text-transform: uppercase;
  letter-spacing: .04em;
  color: #1f6f78;
  padding: .2em .35em 0;
}
</style>
