<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!plantio" description="Plantio não encontrado" style="margin-top: 24px;">
      <template #extra>
        <n-button @click="goToPlantas">Ir para minhas plantas</n-button>
      </template>
    </n-empty>

    <!-- Mirrors the "Plantio" detail modal in MinhasPlantas.vue, minus the
         add-photo / edit / delete controls (this is a read-only shareable view). -->
    <n-card
      v-else
      class="detail-card detail-modal-card"
      style="width: 560px; max-width: 100vw;"
      :bordered="false"
      size="huge"
      :content-style="detailModalContentStyle"
      :header-style="detailModalHeaderStyle"
    >
      <template #header>
        <div class="modal-title-header">
          <span class="modal-title-text" style="display: flex; align-items: center; gap: 8px;">
            <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg>
            <span>Plantio</span>
          </span>
          <div v-if="plantio.creator" class="modal-creator-chip">
            <UserChip :user="plantio.creator" />
          </div>
        </div>
      </template>

      <n-space vertical size="medium">

        <!-- Share button (left) + visibility indicator (right), space-between. -->
        <div class="visibility-share-row">
          <n-button
            text
            size="small"
            title="Compartilhar este plantio"
            @click="share"
          >
            <template #icon>
              <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg></n-icon>
            </template>
            Compartilhar
          </n-button>
          <n-icon :size="16" :title="VIS_LABELS_M[plantio.visibility]">
            <svg v-if="plantio.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
            <svg v-else-if="plantio.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
            <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
          </n-icon>
        </div>

        <n-tag v-if="plantio.denounced" type="error" size="small">Denunciado</n-tag>

        <!-- Description -->
        <div v-if="plantio.descricao" class="plantio-detail-desc">
          {{ plantio.descricao }}
        </div>

        <!-- ZARC planting-risk verdict — only shown when there's a real verdict. -->
        <template v-if="plantio.zarc && (plantio.zarc.reason === 'ok' || plantio.zarc.reason === 'out_of_window')">
          <n-alert
            :type="plantio.zarc.reason === 'ok' ? 'success' : 'warning'"
            :title="plantio.zarc.reason === 'ok'
              ? '✅ Dentro da janela de plantio ZARC'
              : '⚠️ Fora da janela de plantio ZARC'"
          >
            <div>
              Plantado no {{ plantio.zarc.decendio_label }} em
              {{ plantio.zarc.municipio_nome }}<span v-if="plantio.zarc.uf">/{{ plantio.zarc.uf }}</span>.
            </div>
            <div v-if="plantio.zarc.reason === 'ok'" style="margin-top: 4px;">
              Risco climático: <strong>{{ plantio.zarc.risco_pct }}%</strong>
              (safra {{ plantio.zarc.safra }}).
            </div>
            <div v-else style="margin-top: 4px;">
              Esta data não consta nas janelas recomendadas pelo ZARC para esta
              cultura, município e solo (safra {{ plantio.zarc.safra }}).
            </div>
          </n-alert>
        </template>

        <!-- Image carousel (read-only) -->
        <n-spin v-if="imagensLoading" />
        <template v-else>
          <div v-if="imagens.length > 0" class="plantio-detail-gallery" :style="isMobileViewport ? 'margin: 0 -10px; width: calc(100% + 20px); border-radius: 0;' : ''">
            <n-carousel
              :show-dots="imagens.length > 1"
              :show-arrow="imagens.length > 1"
              :autoplay="false"
              class="plantio-detail-carousel"
            >
              <div v-for="img in imagens" :key="img.id" class="plantio-detail-slide">
                <ImagemOuVideo :imagem="img.imagem" />
                <div class="plantio-detail-slide-date">
                  {{ new Date(img.data_da_imagem ?? plantio.data_plantio ?? img.created_at)
                      .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                  <div v-if="img.creator" class="plantio-detail-slide-author">
                    <UserChip :user="img.creator" />
                  </div>
                </div>
              </div>
            </n-carousel>
          </div>
          <div v-else class="plantio-detail-photo-empty">🌱 Nenhuma foto ainda</div>
        </template>

        <!-- Plantio date stamp, sits right above the "Anotações" divider. -->
        <div class="modal-date-stamp" style="justify-content: flex-start;">
          <span class="modal-date-stamp-label">Data do Plantio:</span>
          <span class="colheita-detail-value">
            {{ plantio.data_plantio
                ? new Date(plantio.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
                : 'sem data' }}
          </span>
        </div>

        <div class="plantios-list-header" style="margin-top: 85px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 14px;">
          <span style="display: flex; align-items: center; gap: 6px;">
            <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M20,2H4A2,2 0 0,0 2,4V22L6,18H20A2,2 0 0,0 22,16V4A2,2 0 0,0 20,2Z"/></svg>
            Anotações ({{ comentarios.length }})
          </span>
        </div>
        <n-spin v-if="comentariosLoading" />
        <template v-else>
          <n-empty
            v-if="comentarios.length === 0"
            description="Nenhuma anotação ainda"
            size="small"
          />
          <div v-else class="plantio-comentarios-list">
            <div v-for="c in comentarios" :key="c.id" class="plantio-comentario-row">
              <div class="plantio-comentario-meta">
                <UserChip :user="c.creator" />
                <span v-if="c.data_do_comentario" class="plantio-comentario-date">
                  {{ new Date(c.data_do_comentario).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                </span>
                <span v-else class="plantio-comentario-date-empty">sem data</span>
              </div>
              <div class="plantio-comentario-text">{{ c.comentario }}</div>
            </div>
          </div>
        </template>

        <!-- Colheitas section, at the bottom. -->
        <n-spin v-if="colheitasLoading" />
        <template v-else>
          <div class="plantios-list-header" style="margin-top: 85px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 14px;">
            <span style="display: flex; align-items: center; gap: 6px;">
              <svg viewBox="0 0 128 128" style="width: 18px; height: 18px;"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg>
              <span>Colheitas ({{ colheitas.length }})</span>
            </span>
          </div>
          <n-empty
            v-if="colheitas.length === 0"
            description="Nenhuma colheita cadastrada"
            size="small"
          />
          <div v-else>
            <div
              v-for="c in colheitas"
              :key="c.id"
              class="plantio-row plantio-row-clickable"
              role="button"
              tabindex="0"
              @click="goToColheita(c.id)"
              @keyup.enter="goToColheita(c.id)"
            >
              <div class="plantio-row-thumb">
                <img v-if="c.imagem_url" :src="c.imagem_url" alt="" />
                <n-icon v-else :size="32" class="plantio-row-emoji-icon"><svg viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg></n-icon>
              </div>
              <div class="plantio-row-body">
                <div class="plantio-row-meta">
                  <span class="plantio-row-date">
                    {{ c.data_colheita
                        ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
                        : 'Data não informada' }}
                  </span>
                  <span v-if="c.quantidade_colhida !== null" class="colheita-qty">
                    {{ c.quantidade_colhida }}{{ c.unidade ? ` ${c.unidade.unidade}` : '' }}
                  </span>
                  <UserChip v-if="c.creator" :user="c.creator" />
                </div>
                <div v-if="c.descricao" class="plantio-row-desc">
                  {{ c.descricao }}
                </div>
              </div>
              <svg class="plantio-row-action" :title="VIS_LABELS_M[c.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                <path v-if="c.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
                <path v-else-if="c.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
              </svg>
            </div>
          </div>
        </template>
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import UserChip from '../components/UserChip.vue'
import ImagemOuVideo from '../components/ImagemOuVideo.vue'

type Visibility = 'private' | 'public' | 'super_public'

interface UserChipShape { id: string; username_slug: string | null; nome: string | null }

/** ZARC planting-risk assessment attached to the plantio by the backend. */
interface ZarcAssessment {
  in_window: boolean | null
  risco_pct: number | null
  decendio_plantio: number | null
  decendio_label: string | null
  safra: string | null
  municipio_ibge: string | null
  municipio_nome: string | null
  uf: string | null
  reason: 'ok' | 'out_of_window' | 'no_data' | 'no_municipio'
    | 'no_crop_code' | 'no_solo' | 'no_date'
}

interface PlantioFull {
  id: string
  data_plantio: string | null
  descricao: string | null
  visibility: Visibility
  denounced: boolean
  created_by: string
  created_at: string
  especie: { id: string; nome_cientifico: string | null } | null
  creator: UserChipShape | null
  zarc: ZarcAssessment | null
}

interface PlantioImagemFull {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChipShape | null
}

interface PlantioComentarioItem {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
  creator: UserChipShape | null
}

interface ColheitaSummary {
  id: string
  data_colheita: string | null
  quantidade_colhida: number | string | null
  descricao: string | null
  visibility: Visibility
  imagem_url: string | null
  unidade: { id: string; unidade: string } | null
  creator: UserChipShape | null
}

// Same visibility labels the modal uses for the read-only indicator/title.
const VIS_LABELS_M: Record<Visibility, string> = {
  private:      'Privado',
  public:       'Amigos',
  super_public: 'Público',
}

const route = useRoute()
const router = useRouter()
const message = useMessage()

const loading = ref(true)
const plantio = ref<PlantioFull | null>(null)
const imagens = ref<PlantioImagemFull[]>([])
const imagensLoading = ref(false)
const colheitas = ref<ColheitaSummary[]>([])
const colheitasLoading = ref(false)
const comentarios = ref<PlantioComentarioItem[]>([])
const comentariosLoading = ref(false)

// Drives the modal's mobile padding tweaks so the page matches it 1:1.
const isMobileViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 640)
const detailModalContentStyle = ref<Record<string, string> | undefined>(undefined)
const detailModalHeaderStyle = ref<Record<string, string> | undefined>(undefined)
function syncViewport() {
  isMobileViewport.value = typeof window !== 'undefined' && window.innerWidth <= 640
  detailModalContentStyle.value = isMobileViewport.value ? { padding: '10px' } : undefined
  detailModalHeaderStyle.value = isMobileViewport.value ? { padding: '8px 10px' } : undefined
}
syncViewport()

async function loadAll(plantioId: string) {
  loading.value = true
  plantio.value = null
  imagens.value = []
  comentarios.value = []
  colheitas.value = []
  try {
    const res = await api.get(`/auth/plantios/${plantioId}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Plantio não encontrado')
      else if (res.status === 403) message.error('Você não tem permissão para ver este plantio')
      else message.error('Erro ao carregar plantio')
      return
    }
    plantio.value = await res.json()
    loadImagens(plantioId)
    loadComentarios(plantioId)
    loadColheitas(plantioId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadImagens(plantioId: string) {
  imagensLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(plantioId: string) {
  comentariosLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silent */ }
  finally { comentariosLoading.value = false }
}

async function loadColheitas(plantioId: string) {
  colheitasLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/colheitas`)
    if (res.ok) colheitas.value = await res.json()
  } catch { /* silent */ }
  finally { colheitasLoading.value = false }
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}
function goToPlantas() { router.push('/plantas') }
function goToColheita(id: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId: id } })
}

async function share() {
  if (!plantio.value) return
  const url = window.location.origin + router.resolve({
    name: 'plantio-detail', params: { plantioId: plantio.value.id },
  }).href
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'Plantio', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); message.success(`Link copiado: ${url}`) }
  catch { message.info(url, { duration: 8000 }) }
}

watch(() => route.params.plantioId, (id) => {
  if (typeof id === 'string') loadAll(id)
})

onMounted(() => {
  window.addEventListener('resize', syncViewport)
  const id = route.params.plantioId
  if (typeof id === 'string') loadAll(id)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport)
})
</script>

<style scoped lang="sass">
.detail-page
  padding: 12px 0

.back-btn
  margin-bottom: 8px
  @media (max-width: 640px)
    display: none

.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto

// Match the modal card chrome (dark bg + edge-to-edge on phones).
.detail-modal-card
  background-color: #101014 !important
  @media (max-width: 640px)
    border-radius: 0
    border: none
    box-shadow: none
    margin: 0
    max-width: 100vw
    width: 100vw

:deep(.detail-modal-card .n-card-header__main)
  font-weight: 700 !important
  font-size: 1.5rem !important

:deep(.detail-modal-card .n-card-header)
  @media (max-width: 640px)
    padding: 8px 10px

.modal-title-header
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px

.modal-title-text
  font-size: 16px
  font-weight: 600

.modal-creator-chip
  display: flex
  justify-content: flex-start
  align-items: baseline

.visibility-share-row
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px
  flex-wrap: wrap

.modal-date-stamp
  display: flex
  justify-content: center
  align-items: baseline
  gap: 6px
  margin-top: 4px

.modal-date-stamp-label
  font-size: 14px
  font-weight: 700
  color: rgba(255, 255, 255, 0.82)

.colheita-detail-value
  font-weight: 400
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.7)

.plantios-list-header
  display: flex
  justify-content: space-between
  align-items: center
  font-size: 0.8rem
  font-weight: bold
  color: rgba(255, 255, 255, 0.6)
  margin-bottom: 6px
  gap: 8px

.plantio-row
  display: flex
  gap: 10px
  align-items: flex-start
  padding: 6px 0
  border-bottom: 1px dashed rgba(255, 255, 255, 0.05)

  &:last-child
    border-bottom: none

.plantio-row-clickable
  cursor: pointer
  transition: background-color 0.15s ease
  border-radius: 4px
  padding: 6px 8px
  margin: 0 -8px

  &:hover
    background-color: rgba(255, 255, 255, 0.04)

  &:focus-visible
    outline: 2px solid rgba(64, 158, 255, 0.5)
    outline-offset: 1px

.plantio-row-thumb
  width: 40px
  height: 40px
  border-radius: 4px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)
  display: flex
  align-items: center
  justify-content: center
  flex-shrink: 0

  img
    width: 100%
    height: 100%
    object-fit: cover
    display: block

.plantio-row-emoji
  font-size: 1.1rem
  opacity: 0.6

.plantio-row-emoji-icon
  opacity: 0.6

.plantio-row-body
  flex: 1
  min-width: 0

.plantio-row-meta
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.85rem

.plantio-row-date
  font-weight: 500

.plantio-row-desc
  margin-top: 2px
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  white-space: pre-wrap
  word-wrap: break-word

.plantio-row-action
  align-self: center
  flex-shrink: 0

.colheita-qty
  display: inline-block
  margin-left: 8px
  padding: 1px 6px
  border-radius: 3px
  background-color: rgba(255, 255, 255, 0.05)
  font-size: 0.8rem

.plantio-detail-desc
  font-size: 0.95rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.5

.plantio-detail-photo-empty
  text-align: center
  font-size: 1rem
  opacity: 0.5
  padding: 2rem 0

.plantio-detail-gallery
  width: 100%
  border-radius: 6px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)

:deep(.plantio-detail-carousel)
  width: 100%
  height: 320px

.plantio-detail-slide
  width: 100%
  height: 320px
  position: relative
  display: flex
  align-items: center
  justify-content: center

  img
    max-width: 100%
    max-height: 320px
    object-fit: contain
    display: block

.plantio-detail-slide-date
  position: absolute
  top: 8px
  left: 8px
  background: rgba(0, 0, 0, 0.6)
  color: #fff
  font-size: 0.8rem
  padding: 4px 8px
  border-radius: 4px
  z-index: 1

.plantio-detail-slide-author
  margin-top: 2px
  font-size: 0.72rem
  opacity: 0.9

.plantio-comentarios-list
  display: flex
  flex-direction: column
  gap: 10px

.plantio-comentario-row
  background-color: rgba(255, 255, 255, 0.04)
  padding: 8px 10px
  border-radius: 4px

.plantio-comentario-meta
  display: flex
  justify-content: flex-start
  align-items: center
  gap: 6px
  margin-bottom: 4px
  flex-wrap: wrap

.plantio-comentario-date
  font-size: 0.8rem
  font-weight: 500

.plantio-comentario-date-empty
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.4)
  font-style: italic

.plantio-comentario-text
  font-size: 0.9rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.4
</style>
