import { useEffect, useState, lazy, Suspense } from 'react'
import { Box, Center, Spinner } from '@chakra-ui/react'
import {Route, Routes} from "react-router-dom"
import { useAuthStore } from './store/authStore'

import Navbar from './components/NavBar'
import EntryHomePage from './pages/EntryHomePage'
import HomePage from './pages/HomePage'
import DetailPage from './pages/DetailPage'
import LoginPage from './pages/LoginPage'

// Everything below is reached by navigating from the home/search/detail
// pages, never needed for the initial paint — split into separate chunks
// so a plain learner never downloads the admin/CRUD bundles.
// Entry -> senses screens (main routes)
const EntryDetailPage = lazy(() => import('./pages/EntryDetailPage'))
const AddEntryPage = lazy(() => import('./pages/AddEntryPage'))
const EditEntryPage = lazy(() => import('./pages/EditEntryPage'))
const EntryStatisticsPage = lazy(() => import('./pages/EntryStatisticsPage'))
const ImportEntriesJson = lazy(() => import('./pages/ImportEntriesJson'))
const GrammarPage = lazy(() => import('./pages/GrammarPage'))
// Old flat words screens, kept under /legacy/* while /api/words still exists
const AddNewEntry = lazy(() => import('./pages/AddNewEntry'))
const AddNewLANG = lazy(() => import('./pages/AddNewLANG'))
const EditWordPage = lazy(() => import('./pages/EditWordPage'))
const LogoutPage = lazy(() => import('./pages/LogoutPage'))
const AddWordsByJson = lazy(() => import('./pages/AddWordsByJson'))
const StatisticsPage = lazy(() => import('./pages/StatisticsPage'))
const ManageUsers = lazy(() => import('./pages/ManageUsers'))






function App() {

  const { isAuthenticated, user, refresh } = useAuthStore();
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  // Try to restore a session from the httpOnly refresh cookie before deciding
  // whether to show the login screen — otherwise every page reload bounces an
  // already-logged-in user back to /login while a valid cookie sits unused.
  useEffect(() => {
    refresh().finally(() => setIsCheckingSession(false));
  }, []);

  if (isCheckingSession) {
    return (
      <Center minH="100vh" bg="bg-canvas">
        <Spinner color="blue.400" thickness="3px" />
      </Center>
    );
  }

  return (
    <>
     { isAuthenticated && user ? (
    <Box minH={"100vh"}>
      <Navbar/>
      <Box px={{ base: 4, md: 8 }} py={6}>
        <Suspense fallback={
          <Center py={20}>
            <Spinner color="blue.400" thickness="3px" />
          </Center>
        }>
          <Routes>
            <Route path='/' element={<EntryHomePage/>} />
            <Route path='/entry/:id' element={<EntryDetailPage/>} />
            <Route path='/add' element={<AddEntryPage/>} />
            <Route path='/edit-entry/:id' element={<EditEntryPage/>} />
            <Route path='/bulk-import' element={<ImportEntriesJson/>} />
            <Route path='/statistics' element={<EntryStatisticsPage/>} />
            <Route path='/grammar' element={<GrammarPage/>} />
            <Route path='/languages' element={<AddNewLANG/>} />
            <Route path='/users' element={<ManageUsers/>} />
            {/* Old flat words screens */}
            <Route path='/legacy' element={<HomePage/>} />
            <Route path='/legacy/add' element={<AddNewEntry/>} />
            <Route path='/details' element={<DetailPage/>} />
            <Route path='/edit-word/:id' element={<EditWordPage />} />
            <Route path='/legacy/bulk-import' element={<AddWordsByJson/>} />
            <Route path='/legacy/statistics' element={<StatisticsPage/>} />
            <Route path='/logout' element={<LogoutPage/>} />
          </Routes>
        </Suspense>
      </Box>
    </Box>)
     : (
      <Box minH={"100vh"}>
          <LoginPage/>
      </Box>
    )}

    
    </>
  )
}

export default App;