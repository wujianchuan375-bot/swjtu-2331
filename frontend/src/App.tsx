import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './components/Login';
import Register from './components/Register';
import Layout from './components/Layout';
import ModelManagement from './components/ModelManagement';
import PredictService from './components/PredictService';
import Profile from './components/Profile';
import ProjectManagement from './components/ProjectManagement';
import { authAPI, isAuthenticated } from './api';
import { User } from './types';
function App() {
 const [isLoggedIn, setIsLoggedIn] = useState(false);
 const [user, setUser] = useState<User | null>(null);
 const [loading, setLoading] = useState(true);
 useEffect(() => {
 const checkAuth = async () => {
 if (isAuthenticated()) {
 try {
 const profile = await authAPI.getProfile();
 setUser(profile);
 setIsLoggedIn(true);
 localStorage.setItem('user_id', profile.id);
 localStorage.setItem('user_name', profile.name);
 }
 catch (err) {
 localStorage.removeItem('access_token');
 setIsLoggedIn(false);
 }
 }
 setLoading(false);
 };
 checkAuth();
 }, []);
 const handleLoginSuccess = async () => {
 try {
 const profile = await authAPI.getProfile();
 setUser(profile);
 setIsLoggedIn(true);
 localStorage.setItem('user_id', profile.id);
 localStorage.setItem('user_name', profile.name);
 }
 catch (err) {
 console.error('Failed to get profile:', err);
 }
 };
 const handleLogout = () => {
 setIsLoggedIn(false);
 setUser(null);
 localStorage.removeItem('user_id');
 localStorage.removeItem('user_name');
 };
 if (loading) {
 return (<div className="min-h-screen flex items-center justify-center">
 <svg className="animate-spin h-12 w-12 text-primary-500" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
 </svg>
 </div>);
 }
 return (<BrowserRouter>
 <Routes>
 <Route path="/" element={isLoggedIn ? (<Navigate to="/models"/>) : (<Login onLoginSuccess={handleLoginSuccess}/>)}/>
 <Route path="/register" element={isLoggedIn ? (<Navigate to="/models"/>) : (<Register />)}/>
 <Route path="/models" element={isLoggedIn && user ? (<Layout user={user} onLogout={handleLogout}>
 <ModelManagement />
 </Layout>) : (<Navigate to="/"/>)}/>
 <Route path="/predict" element={isLoggedIn && user ? (<Layout user={user} onLogout={handleLogout}>
 <PredictService />
 </Layout>) : (<Navigate to="/"/>)}/>
 <Route path="/projects" element={isLoggedIn && user ? (<Layout user={user} onLogout={handleLogout}>
<ProjectManagement />
</Layout>) : (<Navigate to="/"/>)}/>
<Route path="/profile" element={isLoggedIn && user ? (<Layout user={user} onLogout={handleLogout}>
<Profile />
</Layout>) : (<Navigate to="/"/>)}/>
</Routes>
 </BrowserRouter>);
}
export default App;