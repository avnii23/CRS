import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft, MapPin, Calendar, User, Building2, Loader2 } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function ComplaintDetailPage({ user, onLogout }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatResponse, setChatResponse] = useState(null);
  const [loadingChat, setLoadingChat] = useState(false);

  useEffect(() => {
    fetchComplaint();
  }, [id]);

  const fetchComplaint = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/complaints/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setComplaint(response.data);
    } catch (error) {
      toast.error('Failed to fetch complaint details');
      navigate(-1);
    } finally {
      setLoading(false);
    }
  };

  const handleChatQuery = async (queryType) => {
    setLoadingChat(true);
    setChatResponse(null);
    
    try {
      const token = localStorage.getItem('token');
      const response = await axios.post(
        `${API}/chatbot/query`,
        {
          complaint_id: id,
          query_type: queryType
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setChatResponse(response.data.message);
    } catch (error) {
      toast.error('Failed to get response');
    } finally {
      setLoadingChat(false);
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin mx-auto text-blue-600" />
          <p className="mt-4 text-slate-600">Loading complaint details...</p>
        </div>
      </div>
    );
  }

  if (!complaint) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button 
            variant="ghost" 
            onClick={() => navigate(-1)}
            data-testid="back-button"
            className="gap-2 mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">Complaint Details</h1>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Complaint Card */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 mb-2">{complaint.title}</h2>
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
                <div className="text-right">
                  <div className="text-sm text-slate-500 mono">#{complaint.id.slice(0, 8)}</div>
                  <div className="text-xs text-slate-400 mt-1">
                    {new Date(complaint.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="prose prose-sm max-w-none">
                <p className="text-slate-700 leading-relaxed">{complaint.description}</p>
              </div>

              {/* Image */}
              {complaint.image_id && (
                <div className="mt-6">
                  <img 
                    src={`${API}/images/${complaint.image_id}`} 
                    alt="Complaint" 
                    className="image-preview w-full"
                    data-testid="complaint-image"
                  />
                </div>
              )}

              {/* Details Grid */}
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-start gap-3">
                  <User className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500 uppercase font-semibold">Citizen</div>
                    <div className="text-sm text-slate-900">{complaint.citizen_name}</div>
                  </div>
                </div>
                
                {complaint.team && (
                  <div className="flex items-start gap-3">
                    <Building2 className="w-5 h-5 text-slate-400 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-500 uppercase font-semibold">Assigned Team</div>
                      <div className="text-sm text-slate-900">{complaint.team}</div>
                    </div>
                  </div>
                )}
                
                {complaint.deadline && (
                  <div className="flex items-start gap-3">
                    <Calendar className="w-5 h-5 text-slate-400 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-500 uppercase font-semibold">Deadline</div>
                      <div className="text-sm text-slate-900">
                        {new Date(complaint.deadline).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                )}
                
                {complaint.issue_category && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-slate-400 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-500 uppercase font-semibold">Category</div>
                      <div className="text-sm text-slate-900">{complaint.issue_category}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* AI Confidence */}
              {complaint.confidence_score && (
                <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                  <div className="text-sm font-semibold text-blue-900 mb-2">AI Classification</div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-blue-200 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-blue-600 h-full rounded-full" 
                        style={{ width: `${complaint.confidence_score * 100}%` }}
                      ></div>
                    </div>
                    <span className="text-sm text-blue-900 font-medium">
                      {Math.round(complaint.confidence_score * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chatbot Panel */}
          <div className="lg:col-span-1">
            <div className="chatbot-panel p-6 sticky top-8" data-testid="chatbot-panel">
              <h3 className="text-lg font-bold text-slate-900 mb-4">Quick Assistance</h3>
              <p className="text-sm text-slate-600 mb-6">
                Click a button below to get information about your complaint:
              </p>
              
              <div className="space-y-3">
                <Button 
                  onClick={() => handleChatQuery('department')}
                  data-testid="chatbot-department-button"
                  disabled={loadingChat}
                  className="w-full justify-start text-left h-auto py-3 px-4 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 font-normal"
                >
                  Which department will handle my complaint?
                </Button>
                
                <Button 
                  onClick={() => handleChatQuery('status')}
                  data-testid="chatbot-status-button"
                  disabled={loadingChat}
                  className="w-full justify-start text-left h-auto py-3 px-4 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 font-normal"
                >
                  What is my complaint status?
                </Button>
                
                <Button 
                  onClick={() => handleChatQuery('time')}
                  data-testid="chatbot-time-button"
                  disabled={loadingChat}
                  className="w-full justify-start text-left h-auto py-3 px-4 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 font-normal"
                >
                  How long will it take to resolve?
                </Button>
                
                <Button 
                  onClick={() => handleChatQuery('upload')}
                  data-testid="chatbot-upload-button"
                  disabled={loadingChat}
                  className="w-full justify-start text-left h-auto py-3 px-4 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 font-normal"
                >
                  How do I upload an issue?
                </Button>
              </div>

              {/* Response */}
              {loadingChat && (
                <div className="mt-6 p-4 bg-slate-50 rounded-lg text-center">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-blue-600" />
                  <p className="text-sm text-slate-600 mt-2">Getting response...</p>
                </div>
              )}
              
              {chatResponse && !loadingChat && (
                <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100" data-testid="chatbot-response">
                  <div className="text-sm text-blue-900 leading-relaxed">
                    {chatResponse}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}