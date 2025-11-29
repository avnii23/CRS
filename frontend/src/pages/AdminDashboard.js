import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LogOut, Eye, Calendar, Loader2, TrendingUp, AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const DEPARTMENTS = ['Road', 'Electrical', 'Sanitation', 'Drainage'];

export default function AdminDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [assignDepartment, setAssignDepartment] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem('token');
      const [complaintsRes, statsRes] = await Promise.all([
        axios.get(`${API}/complaints/all`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        axios.get(`${API}/stats`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);
      
      setComplaints(complaintsRes.data);
      setStats(statsRes.data);
    } catch (error) {
      toast.error('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  const openAssignDialog = (complaint) => {
    setSelectedComplaint(complaint);
    setAssignDepartment(complaint.department || '');
    setAssignDeadline('');
    setAssignDialogOpen(true);
  };

  const handleAssign = async () => {
    if (!assignDepartment) {
      toast.error('Please select a department');
      return;
    }
    
    setAssigning(true);
    try {
      const token = localStorage.getItem('token');
      await axios.patch(
        `${API}/complaints/${selectedComplaint.id}/assign`,
        {
          department: assignDepartment,
          deadline: assignDeadline || undefined
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      toast.success('Complaint assigned successfully');
      setAssignDialogOpen(false);
      fetchData();
    } catch (error) {
      toast.error('Failed to assign complaint');
    } finally {
      setAssigning(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      submitted: 'bg-blue-100 text-blue-800 border-blue-200',
      assigned: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      in_progress: 'bg-orange-100 text-orange-800 border-orange-200',
      fixed: 'bg-emerald-100 text-emerald-800 border-emerald-200'
    };
    return colors[status] || 'bg-gray-100 text-gray-800 border-gray-200';
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
            <p className="text-sm text-slate-600">Manage and assign complaints</p>
          </div>
          <Button 
            variant="ghost" 
            onClick={onLogout}
            data-testid="logout-button"
            className="gap-2"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Grid */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl font-bold text-slate-900">{stats.total}</div>
                  <div className="text-sm text-slate-600 mt-1">Total Complaints</div>
                </div>
                <TrendingUp className="w-8 h-8 text-blue-600" />
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl font-bold text-blue-600">{stats.by_status.submitted}</div>
                  <div className="text-sm text-slate-600 mt-1">Submitted</div>
                </div>
                <AlertCircle className="w-8 h-8 text-blue-600" />
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
              <div className="text-3xl font-bold text-orange-600">{stats.by_status.in_progress}</div>
              <div className="text-sm text-slate-600 mt-1">In Progress</div>
            </div>
            
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
              <div className="text-3xl font-bold text-emerald-600">{stats.by_status.fixed}</div>
              <div className="text-sm text-slate-600 mt-1">Resolved</div>
            </div>
          </div>
        )}

        {/* Department Stats */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            {DEPARTMENTS.map(dept => (
              <div key={dept} className="bg-white p-4 rounded-lg border border-slate-200">
                <div className={`text-xl font-bold department-${dept} inline-block px-3 py-1 rounded-full mb-2`}>
                  {stats.by_department[dept] || 0}
                </div>
                <div className="text-sm text-slate-600">{dept} Dept.</div>
              </div>
            ))}
          </div>
        )}

        {/* Complaints Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
          <div className="p-6 border-b border-slate-200">
            <h2 className="text-xl font-bold text-slate-900">All Complaints</h2>
          </div>
          
          {loading ? (
            <div className="p-12 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />
              <p className="mt-4 text-slate-600">Loading complaints...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">ID</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Title</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Citizen</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Department</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Priority</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {complaints.map((complaint) => (
                    <tr key={complaint.id} className="hover:bg-slate-50" data-testid={`complaint-row-${complaint.id}`}>
                      <td className="px-6 py-4 text-sm text-slate-600 mono">{complaint.id.slice(0, 8)}</td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-slate-900">{complaint.title}</div>
                        <div className="text-xs text-slate-500 mt-1">{complaint.citizen_name}</div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">{complaint.citizen_name}</td>
                      <td className="px-6 py-4">
                        {complaint.department ? (
                          <span className={`status-badge department-${complaint.department}`}>
                            {complaint.department}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`status-badge ${getStatusColor(complaint.status)}`}>
                          {complaint.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-600 capitalize">{complaint.priority || 'N/A'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          <Button 
                            size="sm" 
                            variant="outline"
                            data-testid={`assign-complaint-${complaint.id}`}
                            onClick={() => openAssignDialog(complaint)}
                          >
                            <Calendar className="w-3 h-3 mr-1" />
                            Assign
                          </Button>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            data-testid={`view-complaint-${complaint.id}`}
                            onClick={() => navigate(`/complaint/${complaint.id}`)}
                          >
                            <Eye className="w-3 h-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Assign Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Complaint</DialogTitle>
            <DialogDescription>
              Assign this complaint to a department and optionally set a deadline.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Department</Label>
              <Select value={assignDepartment} onValueChange={setAssignDepartment}>
                <SelectTrigger data-testid="assign-department-select">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTMENTS.map(dept => (
                    <SelectItem key={dept} value={dept} data-testid={`dept-${dept.toLowerCase()}`}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="deadline">Deadline (Optional)</Label>
              <Input 
                id="deadline"
                data-testid="assign-deadline-input"
                type="date"
                value={assignDeadline}
                onChange={(e) => setAssignDeadline(e.target.value)}
                className="h-12"
              />
            </div>
          </div>
          <DialogFooter>
            <Button 
              onClick={handleAssign} 
              data-testid="confirm-assign-button"
              disabled={assigning}
              className="btn-primary"
            >
              {assigning ? 'Assigning...' : 'Assign'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}