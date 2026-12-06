<template>
  <section class="page" data-module="area-takeover">
    <header class="page-head">
      <div>
        <h2>警戒接管与换岗授权</h2>
        <p class="page-desc">
          区域管控专项：值守手机交班时登记警戒接管单、签发接管授权回执，并把区域确认的授权结果回写到出动班组换岗清单。
        </p>
      </div>
    </header>
    <AreaTakeoverPanel />
  </section>
</template>

<script setup lang="ts">
import AreaTakeoverPanel from './AreaTakeoverPanel.vue'
</script>
