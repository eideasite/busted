<script setup>
import App from './App.vue'
import { useWorkspace } from './stores/workspace.js'

const { theme } = useWorkspace()
</script>

<template>
  <v-app :theme="theme">
    <App />
  </v-app>
</template>
