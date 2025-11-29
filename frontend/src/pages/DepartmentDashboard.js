import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogOut, Eye, CheckCircle2, Loader2, Clock } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function DepartmentDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetchComplaints();
  }, []);

  const fetchComplaints = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/complaints/all`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setComplaints(response.data);
    } catch (error) {
      toast.error('Failed to fetch complaints');
    } finally {
      setLoading(false);
    }
  };

  const openStatusDialog = (complaint) => {
    setSelectedComplaint(complaint);
    setNewStatus(complaint.status);
    setStatusDialogOpen(true);
  };

  const handleUpdateStatus = async () => {
    if (!newStatus) {
      toast.error('Please select a status');
      return;
    }
    
    setUpdating(true);
    try {
      const token = localStorage.getItem('token');
      await axios.patch(
        `${API}/complaints/${selectedComplaint.id}/status`,
        { status: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      toast.success('Status updated successfully');
      setStatusDialogOpen(false);
      fetchComplaints();
    } catch (error) {
      toast.error('Failed to update status');
    } finally {
      setUpdating(false);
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

  const activeComplaints = complaints.filter(c => c.status !== 'fixed');
  const fixedComplaints = complaints.filter(c => c.status === 'fixed');

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Department Dashboard</h1>
            <p className="text-sm text-slate-600">Manage assigned complaints</p>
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
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-3xl font-bold text-slate-900">{activeComplaints.length}</div>
                <div className="text-sm text-slate-600 mt-1">Active Complaints</div>
              </div>
              <Clock className="w-8 h-8 text-orange-600" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-3xl font-bold text-emerald-600">{fixedComplaints.length}</div>
                <div className="text-sm text-slate-600 mt-1">Fixed</div>
              </div>
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="text-3xl font-bold text-blue-600">{complaints.length}</div>
            <div className="text-sm text-slate-600 mt-1">Total Assigned</div>
          </div>
        </div>

        {/* Active Complaints */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm mb-8">
          <div className="p-6 border-b border-slate-200">
            <h2 className="text-xl font-bold text-slate-900">Active Complaints</h2>
          </div>
          
          {loading ? (
            <div className="p-12 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />
              <p className="mt-4 text-slate-600">Loading complaints...</p>
            </div>
          ) : activeComplaints.length === 0 ? (
            <div className="p-12 text-center">
              <CheckCircle2 className="w-12 h-12 mx-auto text-slate-400" />
              <p className="mt-4 text-slate-600">No active complaints. Great job!</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {activeComplaints.map((complaint) => (
                <div key={complaint.id} className="p-6 hover:bg-slate-50" data-testid={`complaint-item-${complaint.id}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-slate-900 mb-2">{complaint.title}</h3>
                      <p className="text-sm text-slate-600 mb-3">{complaint.description}</p>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <span className={`status-badge ${getStatusColor(complaint.status)}`}>
                          {complaint.status.replace('_', ' ')}
                        </span>
                        {complaint.department && (
                          <span className={`status-badge department-${complaint.department}`}>
                            {complaint.department}
                          </span>
                        )}
                        {complaint.priority && (
                          <span className="status-badge bg-slate-100 text-slate-700 border-slate-200">
                            {complaint.priority} priority
                          </span>
                        )}
                      </div>
                      {complaint.deadline && (
                        <div className="text-sm text-slate-600">
                          <Clock className="w-3 h-3 inline mr-1" />
                          Deadline: {new Date(complaint.deadline).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 ml-4">
                      <Button 
                        size="sm" 
                        variant="outline"
                        data-testid={`update-status-${complaint.id}`}
                        onClick={() => openStatusDialog(complaint)}
                      >
                        Update Status
                      </Button>
                      <Button 
                        size="sm" 
                        variant="ghost"
                        data-testid={`view-complaint-${complaint.id}`}
                        onClick={() => navigate(`/complaint/${complaint.id}`)}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fixed Complaints */}
        {fixedComplaints.length > 0 && (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-900">Resolved Complaints</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {fixedComplaints.map((complaint) => (
                <div key={complaint.id} className="p-6 hover:bg-slate-50" data-testid={`fixed-complaint-${complaint.id}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-slate-900 mb-2">{complaint.title}</h3>
                      <p className="text-sm text-slate-600 mb-3 line-clamp-1">{complaint.description}</p>
                      <div className="flex flex-wrap gap-2">
                        <span className={`status-badge ${getStatusColor(complaint.status)}`}>
                          <CheckCircle2 className="w-3 h-3" />
                          Fixed
                        </span>
                        {complaint.department && (
                          <span className={`status-badge department-${complaint.department}`}>
                            {complaint.department}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button 
                      size="sm" 
                      variant="ghost"
                      onClick={() => navigate(`/complaint/${complaint.id}`)}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Status Update Dialog */}
      <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Complaint Status</DialogTitle>
            <DialogDescription>
              Change the status of this complaint to reflect its current progress.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Select value={newStatus} onValueChange={setNewStatus}>
              <SelectTrigger data-testid="status-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="assigned" data-testid="status-assigned">Assigned</SelectItem>
                <SelectItem value="in_progress" data-testid="status-in-progress">In Progress</SelectItem>
                <SelectItem value="fixed" data-testid="status-fixed">Fixed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button 
              onClick={handleUpdateStatus} 
              data-testid="confirm-status-button"
              disabled={updating}
              className="btn-primary"
            >
              {updating ? 'Updating...' : 'Update Status'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}