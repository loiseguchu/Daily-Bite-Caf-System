import React, { useState, useEffect, useMemo } from 'react';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, 
  collection, doc, getDoc, setDoc, onSnapshot, query, where, orderBy, limit, 
  Timestamp, handleFirestoreError, OperationType, User, serverTimestamp 
} from './firebase';
import { 
  LayoutDashboard, 
  PlusCircle, 
  MinusCircle, 
  History, 
  PieChart, 
  Settings, 
  LogOut, 
  User as UserIcon,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  Filter,
  Download,
  ShieldCheck,
  FileText,
  Users,
  Tag,
  Trash2
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  PieChart as RePieChart, Pie, Cell 
} from 'recharts';
import { format, startOfMonth, endOfMonth, isSameDay } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
type Role = 'manager' | 'staff' | 'auditor';

interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
}

interface Transaction {
  id: string;
  amount: number;
  date: string;
  category: string;
  description?: string;
  type: 'income' | 'expense';
  authorId: string;
  timestamp: any;
}

interface Budget {
  id: string;
  category: string;
  limit: number;
  month: number;
  year: number;
  authorId: string;
  timestamp: any;
}

interface AuditLog {
  id: string;
  userId: string;
  actionType: string;
  description?: string;
  timestamp: any;
}

// --- Components ---

const ErrorBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      try {
        const parsed = JSON.parse(event.message);
        if (parsed.error) {
          setError(`Firestore Error: ${parsed.error} (${parsed.operationType} on ${parsed.path})`);
        }
      } catch {
        setError(event.message);
      }
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-red-50 p-4">
        <div className="bg-white p-6 rounded-xl shadow-lg border border-red-200 max-w-md w-full">
          <div className="flex items-center gap-3 text-red-600 mb-4">
            <AlertCircle className="w-6 h-6" />
            <h2 className="text-lg font-bold">Something went wrong</h2>
          </div>
          <p className="text-gray-600 text-sm mb-6 break-words">{error}</p>
          <button 
            onClick={() => window.location.reload()}
            className="w-full py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            Reload Application
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
}

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'budgets' | 'reports' | 'logs' | 'users' | 'categories'>('dashboard');
  const [staffPreview, setStaffPreview] = useState(false);
  const [initialTransactionType, setInitialTransactionType] = useState<'income' | 'expense' | null>(null);

  const effectiveRole = useMemo(() => {
    if (profile?.role === 'manager' && staffPreview) return 'staff';
    return profile?.role;
  }, [profile, staffPreview]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      console.log("Auth state changed:", currentUser?.email);
      if (currentUser) {
        setUser(currentUser);
        try {
          console.log("Fetching profile for:", currentUser.uid);
          const userDocRef = doc(db, 'users', currentUser.uid);
          const profileDoc = await getDoc(userDocRef);
          
          if (profileDoc.exists()) {
            console.log("Profile found:", profileDoc.data());
            setProfile(profileDoc.data() as UserProfile);
          } else {
            console.log("No profile found, creating default...");
            // Default role for first-time users (or default admin if email matches)
            const isAdmin = currentUser.email === "loiseguchu14@gmail.com";
            const newProfile: UserProfile = {
              uid: currentUser.uid,
              displayName: currentUser.displayName || 'User',
              email: currentUser.email || '',
              role: isAdmin ? 'manager' : 'staff'
            };
            
            try {
              await setDoc(userDocRef, newProfile);
              console.log("Profile created successfully");
              setProfile(newProfile);
              
              // Log initial profile creation
              await setDoc(doc(collection(db, 'audit_logs')), {
                userId: currentUser.uid,
                actionType: 'PROFILE_CREATED',
                description: `User profile created with role: ${newProfile.role}`,
                timestamp: serverTimestamp()
              });
            } catch (setErr) {
              console.error("Error creating profile:", setErr);
              handleFirestoreError(setErr, OperationType.CREATE, 'users');
            }
          }
        } catch (error) {
          console.error("Error loading profile:", error);
          handleFirestoreError(error, OperationType.GET, 'users');
        } finally {
          setLoading(false);
        }
      } else {
        setUser(null);
        setProfile(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Login failed', error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setActiveTab('dashboard');
    } catch (error) {
      console.error('Logout failed', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#E4E3E0]">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-zinc-800 rounded-full" />
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">Initializing System...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-mesh-pattern p-4 relative overflow-hidden">
        {/* Decorative background elements */}
        <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-vibrant-orange/10 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-warm-olive/10 rounded-full blur-[120px] animate-pulse delay-700" />
        
        <div className="max-w-5xl w-full grid grid-cols-1 md:grid-cols-2 bg-white/80 backdrop-blur-xl border border-white/20 rounded-[40px] shadow-2xl overflow-hidden relative z-10">
          <div className="hidden md:block relative group overflow-hidden">
            <img 
              src="https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=1000&auto=format&fit=crop" 
              alt="Cafe Atmosphere" 
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
            <div className="absolute bottom-12 left-12 right-12 text-white">
              <div className="w-12 h-1 bg-vibrant-orange mb-6 rounded-full" />
              <h2 className="font-serif italic text-4xl mb-4 leading-tight">Crafting Moments,<br />Managing Success.</h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] opacity-80 leading-loose">The ultimate companion for your culinary journey.</p>
            </div>
          </div>
          
          <div className="p-16 flex flex-col justify-center bg-white/40">
            <div className="mb-16">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-zinc-900 rounded-2xl flex items-center justify-center rotate-3 group-hover:rotate-0 transition-transform">
                  <DollarSign className="text-vibrant-orange w-5 h-5" />
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.4em] text-zinc-400 font-bold">System v2.0</span>
              </div>
              <h1 className="font-serif italic text-6xl mb-4 text-zinc-900 tracking-tight">Daily Bite</h1>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-vibrant-orange font-bold">Precision Budgeting & Audit</p>
            </div>
            
            <div className="space-y-6">
              <button 
                onClick={handleLogin}
                className="w-full py-6 bg-zinc-900 text-white font-mono text-xs uppercase tracking-[0.3em] rounded-[24px] hover:bg-vibrant-orange transition-all duration-500 flex items-center justify-center gap-4 shadow-xl hover:shadow-vibrant-orange/30 group active:scale-[0.98]"
              >
                <UserIcon className="w-4 h-4 group-hover:scale-110 transition-transform" />
                Secure Login
              </button>
              
              <div className="flex items-center gap-4 py-4">
                <div className="flex-1 h-px bg-zinc-100" />
                <span className="font-mono text-[9px] text-zinc-300 uppercase tracking-widest">Authorized Personnel Only</span>
                <div className="flex-1 h-px bg-zinc-100" />
              </div>
            </div>
            
            <div className="mt-12 flex items-center gap-6">
              <div className="flex -space-x-3">
                {[1,2,3].map(i => (
                  <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-zinc-100 flex items-center justify-center overflow-hidden">
                    <img src={`https://picsum.photos/seed/user${i}/100/100`} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                ))}
              </div>
              <p className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Joined by 50+ staff members</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#FDFCFB] flex flex-col md:flex-row relative overflow-hidden">
        {/* Decorative global elements */}
        <div className="fixed top-0 right-0 w-[800px] h-[800px] bg-vibrant-orange/5 rounded-full blur-[150px] -mr-96 -mt-96 pointer-events-none" />
        <div className="fixed bottom-0 left-0 w-[800px] h-[800px] bg-warm-olive/5 rounded-full blur-[150px] -ml-96 -mb-96 pointer-events-none" />

        {/* Sidebar */}
        <aside className="w-full md:w-80 bg-white text-zinc-900 flex flex-col border-r border-zinc-100 shadow-2xl relative z-20 shrink-0">
          <div className="p-10 border-b border-zinc-50 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-vibrant-orange/5 rounded-full -mr-16 -mt-16 blur-2xl" />
            <h2 className="font-serif italic text-4xl text-zinc-900 mb-2 relative z-10">Daily Bite</h2>
            <div className="flex items-center gap-2 relative z-10">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-400 font-bold">System Online</span>
            </div>
          </div>

          <nav className="flex-1 p-8 space-y-4 overflow-y-auto custom-scrollbar">
            <NavItem 
              icon={<LayoutDashboard className="w-4 h-4" />} 
              label="Dashboard" 
              active={activeTab === 'dashboard'} 
              onClick={() => setActiveTab('dashboard')} 
            />
            <NavItem 
              icon={<History className="w-4 h-4" />} 
              label="Transactions" 
              active={activeTab === 'transactions'} 
              onClick={() => setActiveTab('transactions')} 
            />
            {effectiveRole !== 'staff' && (
              <>
                <NavItem 
                  icon={<PieChart className="w-4 h-4" />} 
                  label="Budgets" 
                  active={activeTab === 'budgets'} 
                  onClick={() => setActiveTab('budgets')} 
                />
                <NavItem 
                  icon={<FileText className="w-4 h-4" />} 
                  label="Reports" 
                  active={activeTab === 'reports'} 
                  onClick={() => setActiveTab('reports')} 
                />
              </>
            )}
            {effectiveRole === 'manager' && (
              <>
                <div className="pt-8 pb-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-300 px-4 font-bold">Administration</p>
                </div>
                <NavItem 
                  icon={<Users className="w-4 h-4" />} 
                  label="Users" 
                  active={activeTab === 'users'} 
                  onClick={() => setActiveTab('users')} 
                />
                <NavItem 
                  icon={<Tag className="w-4 h-4" />} 
                  label="Categories" 
                  active={activeTab === 'categories'} 
                  onClick={() => setActiveTab('categories')} 
                />
                <NavItem 
                  icon={<ShieldCheck className="w-4 h-4" />} 
                  label="Audit Logs" 
                  active={activeTab === 'logs'} 
                  onClick={() => setActiveTab('logs')} 
                />
              </>
            )}
          </nav>

          <div className="p-8 border-t border-zinc-50 bg-zinc-50/30">
            {profile?.role === 'manager' && (
              <button 
                onClick={() => setStaffPreview(!staffPreview)}
                className={cn(
                  "w-full mb-6 py-4 px-4 rounded-2xl text-[10px] font-mono uppercase tracking-[0.2em] font-bold border-2 transition-all duration-500 shadow-sm",
                  staffPreview 
                    ? "bg-vibrant-orange text-white border-vibrant-orange shadow-vibrant-orange/20" 
                    : "bg-white text-zinc-400 border-zinc-100 hover:border-vibrant-orange/30 hover:text-vibrant-orange"
                )}
              >
                {staffPreview ? "Exit Staff Preview" : "Preview as Staff"}
              </button>
            )}
            <div className="flex items-center gap-4 mb-8 p-4 bg-white rounded-[24px] border border-zinc-100 shadow-sm group hover:shadow-md transition-all duration-500">
              <div className="relative">
                <img src={user.photoURL || ''} alt="" className="w-12 h-12 rounded-2xl border-2 border-white shadow-sm group-hover:scale-110 transition-transform duration-500" referrerPolicy="no-referrer" />
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full shadow-sm" />
              </div>
              <div className="overflow-hidden">
                <p className="text-sm font-bold text-zinc-900 truncate">{profile?.displayName}</p>
                <p className="text-[10px] font-mono uppercase text-vibrant-orange font-bold tracking-[0.2em] truncate">{effectiveRole}</p>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="w-full py-4 flex items-center justify-center gap-3 text-[10px] font-mono uppercase tracking-[0.3em] font-bold text-zinc-400 hover:text-rose-500 transition-all duration-300 border-2 border-zinc-100 rounded-2xl hover:border-rose-100 hover:bg-rose-50/30"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col overflow-hidden h-screen relative z-10">
          <header className="h-24 bg-white/80 backdrop-blur-xl border-b border-zinc-100 flex items-center justify-between px-12 shrink-0">
            <div className="flex items-center gap-6">
              <div className="w-1 h-8 bg-vibrant-orange rounded-full" />
              <div>
                <h3 className="font-serif italic text-3xl text-zinc-900 capitalize leading-none">{activeTab}</h3>
                <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-zinc-400 mt-1 font-bold">System Management Interface</p>
              </div>
              {staffPreview && (
                <span className="ml-4 px-3 py-1 bg-vibrant-orange/10 text-vibrant-orange text-[9px] font-mono uppercase tracking-widest rounded-full border border-vibrant-orange/20 font-bold animate-pulse">
                  Staff Preview Mode
                </span>
              )}
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-[11px] font-mono text-zinc-900 uppercase tracking-widest font-bold">{format(new Date(), 'EEEE, MMMM do')}</p>
                <p className="text-[9px] font-mono text-zinc-400 uppercase tracking-widest">{format(new Date(), 'yyyy')}</p>
              </div>
              <div className="w-px h-8 bg-zinc-100" />
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                <Calendar className="w-4 h-4 text-zinc-400" />
              </div>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-12 custom-scrollbar bg-mesh-pattern">
            <div className="max-w-7xl mx-auto">
              {activeTab === 'dashboard' && (
                <DashboardView 
                  profile={profile} 
                  effectiveRole={effectiveRole} 
                  onQuickAction={(type) => {
                    setInitialTransactionType(type);
                    setActiveTab('transactions');
                  }}
                />
              )}
              {activeTab === 'transactions' && (
                <TransactionsView 
                  profile={profile} 
                  effectiveRole={effectiveRole} 
                  initialType={initialTransactionType}
                  onFormClose={() => setInitialTransactionType(null)}
                />
              )}
              {activeTab === 'budgets' && effectiveRole !== 'staff' && <BudgetsView profile={profile} />}
              {activeTab === 'reports' && effectiveRole !== 'staff' && <ReportsView profile={profile} />}
              {activeTab === 'logs' && effectiveRole === 'manager' && <AuditLogsView profile={profile} />}
              {activeTab === 'users' && effectiveRole === 'manager' && <UserManagementView profile={profile} />}
              {activeTab === 'categories' && effectiveRole === 'manager' && <CategoriesView profile={profile} />}
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
};

// --- Sub-Components ---

const NavItem: React.FC<{ icon: React.ReactNode, label: string, active: boolean, onClick: () => void }> = ({ icon, label, active, onClick }) => (
  <button 
    onClick={onClick}
    className={cn(
      "w-full flex items-center gap-3 px-5 py-4 rounded-2xl text-[10px] font-mono uppercase tracking-[0.2em] font-bold transition-all duration-300",
      active ? "bg-zinc-900 text-white shadow-lg shadow-zinc-900/20" : "text-zinc-400 hover:bg-zinc-50 hover:text-zinc-900"
    )}
  >
    <div className={cn("p-1.5 rounded-lg transition-colors", active ? "bg-vibrant-orange/20 text-vibrant-orange" : "bg-zinc-100 text-zinc-400")}>
      {icon}
    </div>
    {label}
  </button>
);

const DashboardView: React.FC<{ 
  profile: UserProfile | null, 
  effectiveRole: Role | undefined,
  onQuickAction: (type: 'income' | 'expense') => void 
}> = ({ profile, effectiveRole, onQuickAction }) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);

  useEffect(() => {
    let q = query(collection(db, 'transactions'), orderBy('timestamp', 'desc'), limit(50));
    if (effectiveRole === 'staff') {
      q = query(collection(db, 'transactions'), where('authorId', '==', profile?.uid), orderBy('timestamp', 'desc'), limit(50));
    }
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'));
    return () => unsubscribe();
  }, [profile, effectiveRole]);

  useEffect(() => {
    const q = query(collection(db, 'budgets'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setBudgets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Budget)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'budgets'));
    return () => unsubscribe();
  }, []);

  const stats = useMemo(() => {
    if (effectiveRole === 'staff') return null;
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const monthTransactions = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() + 1 === currentMonth && d.getFullYear() === currentYear;
    });

    const income = monthTransactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const expenses = monthTransactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    const profit = income - expenses;

    return { income, expenses, profit };
  }, [transactions, effectiveRole]);

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      {/* Hero Section */}
      <div className="relative h-80 rounded-[50px] overflow-hidden bg-zinc-900 text-white p-16 flex flex-col justify-center shadow-2xl group border border-white/10">
        <img 
          src={effectiveRole === 'staff' 
            ? "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?q=80&w=1000&auto=format&fit=crop" 
            : "https://images.unsplash.com/photo-1442512595331-e89e73853f31?q=80&w=1000&auto=format&fit=crop"} 
          alt="Cafe Interior" 
          className="absolute inset-0 w-full h-full object-cover opacity-60 transition-transform duration-1000 group-hover:scale-110"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent" />
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-14 h-14 bg-vibrant-orange rounded-[20px] flex items-center justify-center shadow-2xl shadow-vibrant-orange/40 rotate-3 group-hover:rotate-0 transition-transform duration-500">
              <Calendar className="w-7 h-7 text-white" />
            </div>
            <div>
              <span className="font-mono text-[12px] uppercase tracking-[0.5em] text-white/90 font-bold block">{format(new Date(), 'MMMM yyyy')}</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-vibrant-orange font-bold">Operational Cycle Active</span>
            </div>
          </div>
          <h2 className="font-serif italic text-7xl mb-6 tracking-tight leading-none">
            {effectiveRole === 'staff' ? 'Ready for service,' : 'Welcome back,'} <span className="text-vibrant-orange">{profile?.displayName?.split(' ')[0]}</span>
          </h2>
          <div className="flex items-center gap-6">
            <div className="px-5 py-2 bg-white/10 backdrop-blur-md text-white rounded-full font-mono text-[10px] uppercase tracking-[0.3em] font-bold border border-white/20">
              {effectiveRole === 'staff' ? 'Staff Operations' : 'Executive Management'}
            </div>
            <div className="w-2 h-2 rounded-full bg-vibrant-orange animate-pulse" />
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-white/60 font-medium">
              {effectiveRole === 'staff' ? 'Your personal performance ledger' : 'Enterprise-wide financial oversight'}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Actions for Staff */}
      {effectiveRole === 'staff' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <button 
            onClick={() => onQuickAction('income')}
            className="p-10 bg-white border border-zinc-100 rounded-[40px] shadow-sm hover:shadow-2xl hover:translate-y-[-8px] transition-all duration-500 flex items-center gap-8 group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700" />
            <div className="w-20 h-20 bg-soft-emerald rounded-3xl flex items-center justify-center group-hover:bg-emerald-500 transition-colors duration-500 shadow-inner">
              <PlusCircle className="w-10 h-10 text-emerald-600 group-hover:text-white transition-colors" />
            </div>
            <div className="text-left relative z-10">
              <h4 className="font-serif italic text-3xl text-zinc-900 mb-1">Record Sale</h4>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold">Log new daily income</p>
            </div>
          </button>
          <button 
            onClick={() => onQuickAction('expense')}
            className="p-10 bg-white border border-zinc-100 rounded-[40px] shadow-sm hover:shadow-2xl hover:translate-y-[-8px] transition-all duration-500 flex items-center gap-8 group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/5 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700" />
            <div className="w-20 h-20 bg-soft-rose rounded-3xl flex items-center justify-center group-hover:bg-rose-500 transition-colors duration-500 shadow-inner">
              <MinusCircle className="w-10 h-10 text-rose-600 group-hover:text-white transition-colors" />
            </div>
            <div className="text-left relative z-10">
              <h4 className="font-serif italic text-3xl text-zinc-900 mb-1">Log Expense</h4>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold">Record operational costs</p>
            </div>
          </button>
        </div>
      )}

      {/* Stats Grid - Only for non-staff */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <StatCard 
            title="Total Revenue" 
            value={stats.income} 
            icon={<TrendingUp className="text-emerald-500" />} 
            color="bg-soft-emerald border-emerald-100" 
            image="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=500&auto=format&fit=crop"
          />
          <StatCard 
            title="Operational Costs" 
            value={stats.expenses} 
            icon={<TrendingDown className="text-rose-500" />} 
            color="bg-soft-rose border-rose-100" 
            image="https://images.unsplash.com/photo-1554224155-6726b3ff858f?q=80&w=500&auto=format&fit=crop"
          />
          <StatCard 
            title="Net Performance" 
            value={stats.profit} 
            icon={<DollarSign className="text-vibrant-orange" />} 
            color="bg-soft-amber border-amber-100" 
            image="https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?q=80&w=500&auto=format&fit=crop"
          />
        </div>
      )}

      <div className={cn("grid grid-cols-1 gap-8", effectiveRole !== 'staff' ? "lg:grid-cols-2" : "lg:grid-cols-1")}>
        {/* Recent Transactions */}
        <div className="bg-white border border-zinc-100 rounded-[40px] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-500">
          <div className="p-10 border-b border-zinc-50 flex items-center justify-between bg-zinc-50/30">
            <div>
              <h4 className="font-serif italic text-3xl text-zinc-900">{effectiveRole === 'staff' ? 'My Activity' : 'Recent Activity'}</h4>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 mt-2 font-bold">Latest 10 entries</p>
            </div>
            <div className="p-4 bg-white rounded-2xl shadow-sm border border-zinc-100">
              <History className="w-6 h-6 text-vibrant-orange" />
            </div>
          </div>
          <div className="divide-y divide-zinc-50 max-h-[600px] overflow-y-auto custom-scrollbar">
            {transactions.slice(0, 10).map(t => (
              <div key={t.id} className="p-8 flex items-center justify-between hover:bg-zinc-50/80 transition-all duration-300 group">
                <div className="flex items-center gap-6">
                  <div className={cn(
                    "w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-500 group-hover:rotate-6 group-hover:scale-110 shadow-sm",
                    t.type === 'income' ? "bg-soft-emerald text-emerald-600" : "bg-soft-rose text-rose-600"
                  )}>
                    {t.type === 'income' ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
                  </div>
                  <div>
                    <p className="text-lg font-bold text-zinc-900 group-hover:text-vibrant-orange transition-colors">{t.category}</p>
                    <div className="flex items-center gap-3 mt-2">
                      <p className="text-[10px] font-mono text-zinc-400 uppercase tracking-[0.2em] font-bold">{format(new Date(t.date), 'MMM dd, yyyy')}</p>
                      {effectiveRole !== 'staff' && (
                        <>
                          <div className="w-1.5 h-1.5 rounded-full bg-zinc-200" />
                          <p className="text-[10px] font-mono text-vibrant-orange uppercase tracking-[0.2em] font-bold">ID: {t.authorId.slice(0, 5)}</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className={cn(
                    "font-mono text-xl font-bold tracking-tight",
                    t.type === 'income' ? "text-emerald-600" : "text-rose-600"
                  )}>
                    {t.type === 'income' ? '+' : '-'}KES {t.amount.toLocaleString()}
                  </p>
                  <div className="flex items-center justify-end gap-1.5 mt-2">
                    <ShieldCheck className="w-3 h-3 text-emerald-500" />
                    <p className="text-[9px] font-mono text-zinc-300 uppercase tracking-[0.3em] font-bold">Verified</p>
                  </div>
                </div>
              </div>
            ))}
            {transactions.length === 0 && (
              <div className="p-24 text-center">
                <div className="w-20 h-20 bg-zinc-50 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                  <History className="w-10 h-10 text-zinc-200" />
                </div>
                <p className="font-mono text-[11px] text-zinc-400 uppercase tracking-[0.4em] font-bold">No activity recorded yet</p>
              </div>
            )}
          </div>
        </div>

        {/* Budget Health - Only for non-staff */}
        {effectiveRole !== 'staff' && (
          <div className="bg-white border border-zinc-100 rounded-[40px] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-500">
            <div className="p-10 border-b border-zinc-50 flex items-center justify-between bg-zinc-50/30">
              <div>
                <h4 className="font-serif italic text-3xl text-zinc-900">Budget Health</h4>
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 mt-2 font-bold">Real-time utilization</p>
              </div>
              <div className="p-4 bg-white rounded-2xl shadow-sm border border-zinc-100">
                <PieChart className="w-6 h-6 text-vibrant-orange" />
              </div>
            </div>
            <div className="p-10 space-y-10">
              {budgets.length > 0 ? budgets.map(b => {
                const spent = transactions
                  .filter(t => t.category === b.category && t.type === 'expense')
                  .reduce((acc, t) => acc + t.amount, 0);
                const percent = Math.min((spent / b.limit) * 100, 100);
                const isWarning = percent >= 80;
                const isCritical = percent >= 100;

                return (
                  <div key={b.id} className="space-y-4 group">
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-lg font-bold text-zinc-900 group-hover:text-vibrant-orange transition-colors">{b.category}</p>
                        <p className="text-[11px] font-mono text-zinc-400 uppercase tracking-[0.2em] mt-2 font-bold">
                          KES {spent.toLocaleString()} / <span className="text-zinc-900">{b.limit.toLocaleString()}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={cn(
                          "text-sm font-mono font-bold uppercase tracking-[0.2em]",
                          isCritical ? "text-rose-600" : isWarning ? "text-orange-500" : "text-emerald-600"
                        )}>
                          {Math.round(percent)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-3 bg-zinc-50 rounded-full overflow-hidden p-1 border border-zinc-100 shadow-inner">
                      <div 
                        className={cn(
                          "h-full rounded-full transition-all duration-1000 ease-out",
                          isCritical ? "bg-rose-gradient shadow-[0_0_15px_rgba(244,63,94,0.4)]" : 
                          isWarning ? "bg-vibrant-gradient shadow-[0_0_15px_rgba(251,146,60,0.4)]" : 
                          "bg-emerald-gradient shadow-[0_0_15px_rgba(16,185,129,0.4)]"
                        )}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              }) : (
                <div className="p-24 text-center">
                  <div className="w-20 h-20 bg-zinc-50 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                    <PieChart className="w-10 h-10 text-zinc-200" />
                  </div>
                  <p className="font-mono text-[11px] text-zinc-400 uppercase tracking-[0.4em] font-bold">No budgets defined</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const StatCard: React.FC<{ title: string, value: number, icon: React.ReactNode, color?: string, image?: string }> = ({ title, value, icon, color, image }) => (
  <div className={cn("bg-white border border-zinc-100 p-10 rounded-[40px] shadow-sm hover:shadow-2xl hover:translate-y-[-8px] transition-all duration-500 relative overflow-hidden group", color)}>
    {image && (
      <img 
        src={image} 
        alt="" 
        className="absolute inset-0 w-full h-full object-cover opacity-5 group-hover:opacity-10 transition-opacity duration-500" 
        referrerPolicy="no-referrer"
      />
    )}
    <div className="relative z-10">
      <div className="flex items-center justify-between mb-8">
        <span className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold">{title}</span>
        <div className="p-4 bg-white rounded-2xl shadow-sm border border-zinc-50 group-hover:scale-110 transition-transform duration-500">
          {icon}
        </div>
      </div>
      <p className="text-5xl font-serif italic text-zinc-900 tracking-tight">KES {value.toLocaleString()}</p>
      <div className="mt-4 flex items-center gap-2">
        <div className="w-1 h-1 rounded-full bg-zinc-300" />
        <p className="font-mono text-[9px] text-zinc-400 uppercase tracking-widest">Updated just now</p>
      </div>
    </div>
  </div>
);

const TransactionsView: React.FC<{ 
  profile: UserProfile | null, 
  effectiveRole: Role | undefined,
  initialType?: 'income' | 'expense' | null,
  onFormClose?: () => void
}> = ({ profile, effectiveRole, initialType, onFormClose }) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    amount: '',
    category: '',
    description: '',
    type: 'expense' as 'income' | 'expense',
    date: format(new Date(), 'yyyy-MM-dd')
  });

  useEffect(() => {
    if (initialType) {
      setFormData(prev => ({ ...prev, type: initialType }));
      setShowForm(true);
    }
  }, [initialType]);

  useEffect(() => {
    let q = query(collection(db, 'transactions'), orderBy('timestamp', 'desc'));
    if (effectiveRole === 'staff') {
      q = query(collection(db, 'transactions'), where('authorId', '==', profile?.uid), orderBy('timestamp', 'desc'));
    }
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'));
    return () => unsubscribe();
  }, [profile, effectiveRole]);

  useEffect(() => {
    const q = query(collection(db, 'categories'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'categories'));
    return () => unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.amount || !formData.category) return;

    try {
      const newTransaction = {
        amount: parseFloat(formData.amount),
        category: formData.category,
        description: formData.description,
        type: formData.type,
        date: formData.date,
        authorId: profile?.uid,
        timestamp: serverTimestamp()
      };
      await setDoc(doc(collection(db, 'transactions')), newTransaction);
      
      // Log action
      await setDoc(doc(collection(db, 'audit_logs')), {
        userId: profile?.uid,
        actionType: 'CREATE_TRANSACTION',
        description: `Recorded ${formData.type}: KES ${formData.amount} for ${formData.category}`,
        timestamp: serverTimestamp()
      });

      setFormData({
        amount: '',
        category: '',
        description: '',
        type: 'expense',
        date: format(new Date(), 'yyyy-MM-dd')
      });
      setShowForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'transactions');
    }
  };

  const filteredCategories = categories.filter(c => c.type === formData.type);

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      <div className="flex justify-between items-center">
        <div>
          <h4 className="font-serif italic text-4xl text-zinc-900">Financial Ledger</h4>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 mt-2 font-bold">Manage your daily intake and outgoings</p>
        </div>
        <button 
          onClick={() => {
            if (showForm) onFormClose?.();
            setShowForm(!showForm);
          }}
          className={cn(
            "px-8 py-4 font-mono text-[10px] uppercase tracking-[0.2em] font-bold rounded-2xl flex items-center gap-3 transition-all duration-500 shadow-xl active:scale-[0.98]",
            showForm 
              ? "bg-white text-zinc-400 border border-zinc-100 hover:border-rose-200 hover:text-rose-500" 
              : "bg-zinc-900 text-white hover:bg-vibrant-orange hover:shadow-vibrant-orange/20"
          )}
        >
          {showForm ? 'Cancel Entry' : (
            <>
              <PlusCircle className="w-4 h-4" />
              Record Transaction
            </>
          )}
        </button>
      </div>

      {showForm && (
        <div className="bg-white border border-zinc-100 p-12 rounded-[40px] shadow-2xl animate-in fade-in slide-in-from-top-8 duration-700 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-vibrant-orange/5 rounded-full -mr-32 -mt-32 blur-3xl" />
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-10">
              <div className="w-12 h-12 bg-soft-amber rounded-2xl flex items-center justify-center">
                <FileText className="w-6 h-6 text-vibrant-orange" />
              </div>
              <div>
                <h5 className="font-serif italic text-2xl text-zinc-900">New Entry</h5>
                <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-zinc-400 font-bold">Fill in the details below</p>
              </div>
            </div>
            
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-10">
              <div className="space-y-4">
                <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold flex items-center gap-2">
                  <Tag className="w-3 h-3" />
                  Entry Type
                </label>
                <div className="flex gap-4">
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, type: 'income', category: '' }))}
                    className={cn(
                      "flex-1 py-5 rounded-2xl border-2 font-mono text-[10px] uppercase tracking-[0.2em] font-bold transition-all duration-500",
                      formData.type === 'income' ? "bg-soft-emerald border-emerald-500 text-emerald-700 shadow-lg shadow-emerald-500/10" : "bg-zinc-50 border-zinc-100 text-zinc-400 hover:border-zinc-200"
                    )}
                  >
                    Income
                  </button>
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, type: 'expense', category: '' }))}
                    className={cn(
                      "flex-1 py-5 rounded-2xl border-2 font-mono text-[10px] uppercase tracking-[0.2em] font-bold transition-all duration-500",
                      formData.type === 'expense' ? "bg-soft-rose border-rose-500 text-rose-700 shadow-lg shadow-rose-500/10" : "bg-zinc-50 border-zinc-100 text-zinc-400 hover:border-zinc-200"
                    )}
                  >
                    Expense
                  </button>
                </div>
              </div>
              <div className="space-y-4">
                <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold flex items-center gap-2">
                  <DollarSign className="w-3 h-3" />
                  Amount (KES)
                </label>
                <div className="relative group">
                  <div className="absolute left-5 top-1/2 -translate-y-1/2 text-zinc-400 font-mono text-sm font-bold group-focus-within:text-vibrant-orange transition-colors">KES</div>
                  <input 
                    type="number" 
                    required
                    value={formData.amount}
                    onChange={e => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                    className="w-full pl-16 pr-6 py-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl focus:outline-none focus:border-vibrant-orange focus:ring-8 focus:ring-vibrant-orange/5 transition-all font-mono text-xl font-bold"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="space-y-4">
                <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold flex items-center gap-2">
                  <Tag className="w-3 h-3" />
                  Category
                </label>
                <div className="relative">
                  <select 
                    required
                    value={formData.category}
                    onChange={e => setFormData(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full p-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl focus:outline-none focus:border-vibrant-orange focus:ring-8 focus:ring-vibrant-orange/5 transition-all font-mono text-sm appearance-none font-bold text-zinc-700"
                  >
                    <option value="">Select Category</option>
                    {filteredCategories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                    {filteredCategories.length === 0 && (
                      <option disabled>No categories found. Ask Admin to add some.</option>
                    )}
                  </select>
                  <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-400">
                    <Filter className="w-4 h-4" />
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold flex items-center gap-2">
                  <Calendar className="w-3 h-3" />
                  Date
                </label>
                <input 
                  type="date" 
                  required
                  value={formData.date}
                  onChange={e => setFormData(prev => ({ ...prev, date: e.target.value }))}
                  className="w-full p-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl focus:outline-none focus:border-vibrant-orange focus:ring-8 focus:ring-vibrant-orange/5 transition-all font-mono text-sm font-bold text-zinc-700"
                />
              </div>
              <div className="md:col-span-2 space-y-4">
                <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.3em] font-bold flex items-center gap-2">
                  <FileText className="w-3 h-3" />
                  Description (Optional)
                </label>
                <textarea 
                  value={formData.description}
                  onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full p-6 bg-zinc-50 border-2 border-zinc-100 rounded-2xl focus:outline-none focus:border-vibrant-orange focus:ring-8 focus:ring-vibrant-orange/5 transition-all font-mono text-sm min-h-[120px] font-medium"
                  placeholder="Add some context to this transaction..."
                />
              </div>
              <div className="md:col-span-2 pt-6">
                <button 
                  type="submit"
                  className="w-full py-6 bg-zinc-900 text-white font-mono text-xs uppercase tracking-[0.5em] font-bold rounded-2xl hover:bg-vibrant-orange transition-all duration-500 shadow-2xl hover:shadow-vibrant-orange/40 active:scale-[0.98]"
                >
                  Confirm & Record Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white border border-zinc-100 rounded-[40px] overflow-hidden shadow-sm">
        <div className="p-10 border-b border-zinc-50 flex items-center justify-between bg-zinc-50/30">
          <h4 className="font-serif italic text-2xl text-zinc-900">Transaction History</h4>
          <div className="flex gap-4">
            <button className="p-3 bg-white border border-zinc-100 rounded-xl text-zinc-400 hover:text-vibrant-orange transition-colors">
              <Filter className="w-4 h-4" />
            </button>
            <button className="p-3 bg-white border border-zinc-100 rounded-xl text-zinc-400 hover:text-vibrant-orange transition-colors">
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50/50">
                <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100">Date</th>
                <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100">Category</th>
                <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100">Description</th>
                <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100">Type</th>
                <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100 text-right">Amount</th>
                {effectiveRole !== 'staff' && <th className="p-6 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold border-b border-zinc-100">Author</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {transactions.map(t => (
                <tr key={t.id} className="hover:bg-zinc-50/50 transition-colors group">
                  <td className="p-6 font-mono text-xs text-zinc-500">{format(new Date(t.date), 'MMM dd, yyyy')}</td>
                  <td className="p-6">
                    <span className="text-sm font-bold text-zinc-900 group-hover:text-vibrant-orange transition-colors">{t.category}</span>
                  </td>
                  <td className="p-6 text-sm text-zinc-400 max-w-xs truncate">{t.description || '-'}</td>
                  <td className="p-6">
                    <span className={cn(
                      "px-3 py-1 rounded-full text-[9px] font-mono uppercase tracking-widest font-bold",
                      t.type === 'income' ? "bg-emerald-50 text-emerald-600 border border-emerald-100" : "bg-rose-50 text-rose-600 border border-rose-100"
                    )}>
                      {t.type}
                    </span>
                  </td>
                  <td className={cn(
                    "p-6 font-mono text-sm font-bold text-right",
                    t.type === 'income' ? "text-emerald-600" : "text-rose-600"
                  )}>
                    KES {t.amount.toLocaleString()}
                  </td>
                  {effectiveRole !== 'staff' && (
                    <td className="p-6 font-mono text-[10px] text-zinc-400 uppercase tracking-widest">
                      {t.authorId.slice(0, 8)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {transactions.length === 0 && (
            <div className="p-24 text-center">
              <History className="w-12 h-12 text-zinc-100 mx-auto mb-4" />
              <p className="font-mono text-[11px] text-zinc-400 uppercase tracking-widest">No transaction history found</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const BudgetsView: React.FC<{ profile: UserProfile | null }> = ({ profile }) => {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    category: '',
    limit: '',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  });

  useEffect(() => {
    const q = query(collection(db, 'budgets'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setBudgets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Budget)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'budgets'));
    return () => unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.category || !formData.limit) return;

    try {
      const newBudget = {
        category: formData.category,
        limit: parseFloat(formData.limit),
        month: formData.month,
        year: formData.year,
        authorId: profile?.uid,
        timestamp: serverTimestamp()
      };
      await setDoc(doc(collection(db, 'budgets')), newBudget);
      
      // Log action
      await setDoc(doc(collection(db, 'audit_logs')), {
        userId: profile?.uid,
        actionType: 'CREATE_BUDGET',
        description: `Set budget for ${formData.category}: KES ${formData.limit}`,
        timestamp: serverTimestamp()
      });

      setFormData({
        category: '',
        limit: '',
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear()
      });
      setShowForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'budgets');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h4 className="font-serif italic text-2xl">Budget Planning</h4>
        <button 
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-zinc-900 text-white font-mono text-xs uppercase tracking-widest rounded-lg flex items-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          {showForm ? 'Cancel' : (
            <>
              <PlusCircle className="w-4 h-4" />
              Set Budget
            </>
          )}
        </button>
      </div>

      {showForm && (
        <div className="bg-white border border-zinc-200 p-8 rounded-xl shadow-lg animate-in fade-in slide-in-from-top-4">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Category</label>
              <select 
                required
                value={formData.category}
                onChange={e => setFormData(prev => ({ ...prev, category: e.target.value }))}
                className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900/5"
              >
                <option value="">Select Category</option>
                <option value="Ingredients">Ingredients</option>
                <option value="Utilities">Utilities</option>
                <option value="Staff Wages">Staff Wages</option>
                <option value="Rent">Rent</option>
                <option value="Supplies">Supplies</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Monthly Limit (KES)</label>
              <input 
                type="number" 
                required
                value={formData.limit}
                onChange={e => setFormData(prev => ({ ...prev, limit: e.target.value }))}
                className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900/5"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Month</label>
              <select 
                value={formData.month}
                onChange={e => setFormData(prev => ({ ...prev, month: parseInt(e.target.value) }))}
                className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900/5"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>{format(new Date(2024, i, 1), 'MMMM')}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Year</label>
              <input 
                type="number" 
                value={formData.year}
                onChange={e => setFormData(prev => ({ ...prev, year: parseInt(e.target.value) }))}
                className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900/5"
              />
            </div>
            <div className="md:col-span-2">
              <button 
                type="submit"
                className="w-full py-4 bg-zinc-900 text-white font-mono text-sm uppercase tracking-widest rounded-lg hover:bg-zinc-800 transition-all"
              >
                Create Budget
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {budgets.map(b => (
          <div key={b.id} className="bg-white border border-zinc-200 p-6 rounded-xl shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h5 className="text-lg font-serif italic text-zinc-900">{b.category}</h5>
                <p className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">{format(new Date(b.year, b.month - 1), 'MMMM yyyy')}</p>
              </div>
              <PieChart className="w-4 h-4 text-zinc-300" />
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Limit</p>
              <p className="text-xl font-serif text-zinc-900">KES {b.limit.toLocaleString()}</p>
            </div>
          </div>
        ))}
        {budgets.length === 0 && (
          <div className="md:col-span-3 p-20 text-center bg-white border border-zinc-200 rounded-xl">
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest">No budgets defined yet</p>
          </div>
        )}
      </div>
    </div>
  );
};

const ReportsView: React.FC<{ profile: UserProfile | null }> = ({ profile }) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [dateRange, setDateRange] = useState({
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(endOfMonth(new Date()), 'yyyy-MM-dd')
  });

  useEffect(() => {
    const q = query(collection(db, 'transactions'), orderBy('date', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'));
    return () => unsubscribe();
  }, []);

  const filteredData = useMemo(() => {
    const start = new Date(dateRange.start);
    const end = new Date(dateRange.end);
    
    const filtered = transactions.filter(t => {
      const d = new Date(t.date);
      return d >= start && d <= end;
    });

    // Group by date for chart
    const grouped = filtered.reduce((acc: any, t) => {
      const date = t.date;
      if (!acc[date]) acc[date] = { date, income: 0, expense: 0 };
      if (t.type === 'income') acc[date].income += t.amount;
      else acc[date].expense += t.amount;
      return acc;
    }, {});

    const chartData = Object.values(grouped).sort((a: any, b: any) => a.date.localeCompare(b.date));

    // Group by category for pie
    const categoryGrouped = filtered.filter(t => t.type === 'expense').reduce((acc: any, t) => {
      if (!acc[t.category]) acc[t.category] = 0;
      acc[t.category] += t.amount;
      return acc;
    }, {});

    const pieData = Object.entries(categoryGrouped).map(([name, value]) => ({ name, value }));

    return { chartData, pieData };
  }, [transactions, dateRange]);

  const COLORS = ['#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#d4d4d8', '#e4e4e7'];

  return (
    <div className="space-y-8">
      <div className="bg-white border border-zinc-200 p-6 rounded-xl shadow-sm flex flex-col md:flex-row gap-6 items-end">
        <div className="flex-1 space-y-2">
          <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Start Date</label>
          <input 
            type="date" 
            value={dateRange.start}
            onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))}
            className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none"
          />
        </div>
        <div className="flex-1 space-y-2">
          <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">End Date</label>
          <input 
            type="date" 
            value={dateRange.end}
            onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))}
            className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none"
          />
        </div>
        <button className="px-6 py-3 bg-zinc-900 text-white font-mono text-xs uppercase tracking-widest rounded-lg flex items-center gap-2">
          <Download className="w-4 h-4" />
          Export PDF
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white border border-zinc-200 p-8 rounded-xl shadow-sm h-[400px]">
          <h5 className="font-serif italic text-lg mb-8">Income vs Expenses</h5>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredData.chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: 'monospace' }} />
              <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} />
              <Tooltip 
                contentStyle={{ border: '1px solid #18181b', borderRadius: '8px', fontFamily: 'monospace', fontSize: '10px' }}
              />
              <Legend wrapperStyle={{ paddingTop: '20px', fontFamily: 'monospace', fontSize: '10px', textTransform: 'uppercase' }} />
              <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-zinc-200 p-8 rounded-xl shadow-sm h-[400px]">
          <h5 className="font-serif italic text-lg mb-8">Expense Distribution</h5>
          <ResponsiveContainer width="100%" height="100%">
            <RePieChart>
              <Pie
                data={filteredData.pieData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="value"
              >
                {filteredData.pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip 
                contentStyle={{ border: '1px solid #18181b', borderRadius: '8px', fontFamily: 'monospace', fontSize: '10px' }}
              />
              <Legend wrapperStyle={{ paddingTop: '20px', fontFamily: 'monospace', fontSize: '10px', textTransform: 'uppercase' }} />
            </RePieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

const UserManagementView: React.FC<{ profile: UserProfile | null }> = ({ profile }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'users'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUsers(snapshot.docs.map(doc => doc.data() as UserProfile));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'users'));
    return () => unsubscribe();
  }, []);

  const handleRoleChange = async (userId: string, newRole: Role) => {
    try {
      await setDoc(doc(db, 'users', userId), { role: newRole }, { merge: true });
      await setDoc(doc(collection(db, 'audit_logs')), {
        userId: profile?.uid,
        actionType: 'ROLE_CHANGE',
        description: `Changed role of user ${userId} to ${newRole}`,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    }
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
      <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
        <h4 className="font-serif italic text-lg">User Management</h4>
        <Users className="w-4 h-4 text-zinc-400" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-100">
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Name</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Email</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Current Role</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-50">
            {users.map(u => (
              <tr key={u.uid} className="hover:bg-zinc-50 transition-colors">
                <td className="p-4 text-sm font-medium text-zinc-900">{u.displayName}</td>
                <td className="p-4 text-sm text-zinc-500 font-mono">{u.email}</td>
                <td className="p-4 text-sm">
                  <span className={cn(
                    "text-[10px] font-mono uppercase tracking-widest px-2 py-1 rounded-full",
                    u.role === 'manager' ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-600"
                  )}>
                    {u.role}
                  </span>
                </td>
                <td className="p-4 text-right">
                  <select 
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.uid, e.target.value as Role)}
                    className="text-[10px] font-mono uppercase tracking-widest p-1 border border-zinc-200 rounded bg-white"
                    disabled={u.email === "loiseguchu14@gmail.com"}
                  >
                    <option value="staff">Staff</option>
                    <option value="manager">Manager</option>
                    <option value="auditor">Auditor</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const CategoriesView: React.FC<{ profile: UserProfile | null }> = ({ profile }) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');

  useEffect(() => {
    const q = query(collection(db, 'categories'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'categories'));
    return () => unsubscribe();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    try {
      await setDoc(doc(collection(db, 'categories')), {
        name,
        type,
        authorId: profile?.uid,
        timestamp: serverTimestamp()
      });
      setName('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'categories');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await setDoc(doc(db, 'categories', id), { deleted: true }, { merge: true }); // Soft delete or actual delete
      // For simplicity, actual delete:
      // await deleteDoc(doc(db, 'categories', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'categories');
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-zinc-200 p-8 rounded-xl shadow-sm">
        <h4 className="font-serif italic text-lg mb-6">Manage Categories</h4>
        <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-4">
          <input 
            type="text" 
            placeholder="Category Name"
            value={name}
            onChange={e => setName(e.target.value)}
            className="flex-1 p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none"
            required
          />
          <select 
            value={type}
            onChange={e => setType(e.target.value as 'income' | 'expense')}
            className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none font-mono text-xs uppercase"
          >
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
          <button type="submit" className="px-6 py-3 bg-zinc-900 text-white font-mono text-xs uppercase tracking-widest rounded-lg">
            Add Category
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 bg-emerald-50 border-b border-emerald-100">
            <h5 className="text-xs font-mono uppercase tracking-widest text-emerald-700 font-bold">Income Categories</h5>
          </div>
          <div className="divide-y divide-zinc-50">
            {categories.filter(c => c.type === 'income').map(c => (
              <div key={c.id} className="p-4 flex justify-between items-center group">
                <span className="text-sm font-medium text-zinc-900">{c.name}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 bg-rose-50 border-b border-rose-100">
            <h5 className="text-xs font-mono uppercase tracking-widest text-rose-700 font-bold">Expense Categories</h5>
          </div>
          <div className="divide-y divide-zinc-50">
            {categories.filter(c => c.type === 'expense').map(c => (
              <div key={c.id} className="p-4 flex justify-between items-center group">
                <span className="text-sm font-medium text-zinc-900">{c.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const AuditLogsView: React.FC<{ profile: UserProfile | null }> = ({ profile }) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(100));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'audit_logs'));
    return () => unsubscribe();
  }, []);

  return (
    <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
      <div className="p-6 border-b border-zinc-100">
        <h4 className="font-serif italic text-lg">System Audit Trail</h4>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-100">
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Timestamp</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">User ID</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Action</th>
              <th className="p-4 text-[10px] font-mono text-zinc-400 uppercase tracking-widest">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-50">
            {logs.map(log => (
              <tr key={log.id} className="hover:bg-zinc-50 transition-colors">
                <td className="p-4 text-xs text-zinc-500 font-mono">
                  {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'MMM dd, HH:mm:ss') : '-'}
                </td>
                <td className="p-4 text-xs font-mono text-zinc-400">{log.userId.slice(0, 8)}...</td>
                <td className="p-4">
                  <span className="text-[10px] font-mono uppercase tracking-widest bg-zinc-100 px-2 py-1 rounded text-zinc-600">
                    {log.actionType}
                  </span>
                </td>
                <td className="p-4 text-sm text-zinc-600">{log.description || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && (
          <div className="p-20 text-center">
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest">No audit logs available</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
