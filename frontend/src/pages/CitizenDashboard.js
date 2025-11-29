import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LogOut, Plus, FileText, Eye, Upload, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function CitizenDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  
  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  useEffect(() => {
    fetchComplaints();
  }, []);

  const fetchComplaints = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/complaints/mine`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setComplaints(response.data);
    } catch (error) {
      toast.error('Failed to fetch complaints');
    } finally {
      setLoading(false);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      if (image) {
        formData.append('image', image);
      }
      
      await axios.post(`${API}/complaints/create`, formData, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      toast.success('Complaint submitted successfully! AI is analyzing...');
      setTitle('');
      setDescription('');
      setImage(null);
      setImagePreview(null);
      setDialogOpen(false);
      fetchComplaints();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit complaint');
    } finally {
      setSubmitting(false);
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
            <h1 className="text-2xl font-bold text-slate-900">Citizen Dashboard</h1>
            <p className="text-sm text-slate-600">Welcome back, {user.name}</p>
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="text-3xl font-bold text-slate-900">{complaints.length}</div>
            <div className="text-sm text-slate-600 mt-1">Total Complaints</div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="text-3xl font-bold text-emerald-600">
              {complaints.filter(c => c.status === 'fixed').length}
            </div>
            <div className="text-sm text-slate-600 mt-1">Resolved</div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="text-3xl font-bold text-orange-600">
              {complaints.filter(c => c.status === 'in_progress').length}
            </div>
            <div className="text-sm text-slate-600 mt-1">In Progress</div>
          </div>
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
            <div className="text-3xl font-bold text-blue-600">
              {complaints.filter(c => c.status === 'submitted' || c.status === 'assigned').length}
            </div>
            <div className="text-sm text-slate-600 mt-1">Pending</div>
          </div>
        </div>

        {/* File Complaint Button */}
        <div className="mb-8">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button 
                size="lg" 
                data-testid="file-complaint-button"
                className="btn-primary gap-2"
              >
                <Plus className="w-5 h-5" />
                File New Complaint
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>File a New Complaint</DialogTitle>
                <DialogDescription>
                  Describe your issue and upload an image. Our AI will automatically classify it.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4 py-4">
                  <div>
                    <Label htmlFor="title">Title</Label>
                    <Input 
                      id="title"
                      data-testid="complaint-title-input"
                      placeholder="Brief title of the issue"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                      className="h-12"
                    />
                  </div>
                  <div>
                    <Label htmlFor="description">Description</Label>
                    <Textarea 
                      id="description"
                      data-testid="complaint-description-input"
                      placeholder="Describe the issue in detail (location, severity, etc.)"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                      rows={4}
                    />
                  </div>
                  <div>
                    <Label htmlFor="image">Upload Image (Optional)</Label>
                    <div className="mt-2">
                      <input 
                        type="file" 
                        id="image"
                        data-testid="complaint-image-input"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="hidden"
                      />
                      <label 
                        htmlFor="image" 
                        className="flex items-center justify-center gap-2 h-12 px-4 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors"
                      >
                        <Upload className="w-4 h-4" />
                        {image ? image.name : 'Choose Image'}
                      </label>
                    </div>
                    {imagePreview && (
                      <div className="mt-4">
                        <img src={imagePreview} alt="Preview" className="image-preview" />
                      </div>
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button 
                    type="submit" 
                    data-testid="submit-complaint-button"
                    disabled={submitting}
                    className="btn-primary"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      'Submit Complaint'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Complaints List */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
          <div className="p-6 border-b border-slate-200">
            <h2 className="text-xl font-bold text-slate-900">My Complaints</h2>
          </div>
          
          {loading ? (
            <div className="p-12 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />
              <p className="mt-4 text-slate-600">Loading complaints...</p>
            </div>
          ) : complaints.length === 0 ? (
            <div className="p-12 text-center">
              <FileText className="w-12 h-12 mx-auto text-slate-400" />
              <p className="mt-4 text-slate-600">No complaints yet. File your first complaint above.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {complaints.map((complaint) => (
                <div 
                  key={complaint.id} 
                  className="p-6 hover:bg-slate-50 transition-colors cursor-pointer"
                  onClick={() => navigate(`/complaint/${complaint.id}`)}
                  data-testid={`complaint-item-${complaint.id}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-slate-900 mb-2">{complaint.title}</h3>
                      <p className="text-sm text-slate-600 mb-3 line-clamp-2">{complaint.description}</p>
                      <div className="flex flex-wrap gap-2">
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
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      data-testid={`view-complaint-${complaint.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/complaint/${complaint.id}`);
                      }}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}