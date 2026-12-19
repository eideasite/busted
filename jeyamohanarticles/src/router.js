import { createRouter, createWebHashHistory } from 'vue-router'
import WorkspacePage from './pages/WorkspacePage.vue'

const BackupPage = () => import('./pages/BackupPage.vue')
const BookBuilderPage = () => import('./pages/BookBuilderPage.vue')
const ChangelogPage = () => import('./pages/ChangelogPage.vue')
const PrivacyPolicyPage = () => import('./pages/PrivacyPolicyPage.vue')
const WireframeBuilderPage = () => import('./pages/WireframeBuilderPage.vue')

const routes = [
  { path: '/', redirect: '/compose' },
  { path: '/compose', name: 'compose', component: WorkspacePage, meta: { title: 'Home' } },
  { path: '/profile', name: 'profile', component: WorkspacePage, meta: { title: 'Settings' } },
  { path: '/editor', name: 'editor', component: WorkspacePage, meta: { title: 'Article Editor' } },
  { path: '/seo', name: 'seo', component: WorkspacePage, meta: { title: 'SEO Settings' } },
  { path: '/published', name: 'published', component: WorkspacePage, meta: { title: 'Published Post' } },
  { path: '/articles', name: 'articles', component: WorkspacePage, meta: { title: 'Articles' } },
  { path: '/bookmarks', name: 'bookmarks', component: WorkspacePage, meta: { title: 'Bookmarks' } },
  { path: '/archive', name: 'archive', component: WorkspacePage, meta: { title: 'Archive' } },
  { path: '/book-builder', name: 'book-builder', component: BookBuilderPage, meta: { title: 'Book Builder' } },
  { path: '/wireframe-builder', name: 'wireframe-builder', component: WireframeBuilderPage, meta: { title: 'Wireframe Builder' } },
  { path: '/backup', name: 'backup', component: BackupPage, meta: { title: 'Backup and restore' } },
  { path: '/changelog', name: 'changelog', component: ChangelogPage, meta: { title: 'Changelog' } },
  { path: '/privacy-policy', name: 'privacy-policy', component: PrivacyPolicyPage, meta: { title: 'Privacy Policy' } },
  { path: '/external-ai-tools', name: 'external-ai-tools', component: WorkspacePage, meta: { title: 'Multi-AI Search' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: WorkspacePage, meta: { title: 'Not found' } },
]

export default createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 16, behavior: 'smooth' }
    return { top: 0 }
  },
})
