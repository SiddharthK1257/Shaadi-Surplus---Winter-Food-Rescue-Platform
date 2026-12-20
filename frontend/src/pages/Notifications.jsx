import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';

export const Notifications = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/notifications`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        setNotifications(data.notifications || []);
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [user?.userId, fetchNotifications]);

  const markAsRead = async (notificationId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/notifications/${notificationId}/read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        fetchNotifications();
      }
    } catch (err) {
      console.error('Mark as read error:', err);
    }
  };

  if (loading) {
    return (
      <div className="py-12 px-6 max-w-5xl mx-auto">
        <div className="alert alert-loading">Loading notifications...</div>
      </div>
    );
  }

  const readCount = notifications.filter((n) => n.isRead || n.read).length;
  const unreadCount = notifications.length - readCount;

  return (
    <div className="py-12 px-6">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-3xl font-bold text-gray-900 mb-6">Notifications</h2>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="glass-card p-4 bg-white">
            <div className="text-2xl font-bold text-green-600">{readCount}</div>
            <p className="text-sm text-gray-500">Read</p>
          </div>
          <div className="glass-card p-4 bg-white">
            <div className="text-2xl font-bold text-yellow-600">{unreadCount}</div>
            <p className="text-sm text-gray-500">Unread</p>
          </div>
          <div className="glass-card p-4 bg-white">
            <div className="text-2xl font-bold text-blue-600">{notifications.length}</div>
            <p className="text-sm text-gray-500">Total</p>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="alert alert-info">No notifications yet.</div>
        ) : (
          <ul className="space-y-3">
            {notifications.map((notif) => {
              const id = notif.notificationId || notif.id;
              const isRead = Boolean(notif.isRead ?? notif.read);
              return (
                <li
                  key={id}
                  className={`glass-card p-4 rounded-xl bg-white flex items-start justify-between gap-4 ${
                    !isRead ? 'border-l-4 border-l-blue-500' : ''
                  }`}
                >
                  <div>
                    <h4 className="font-medium text-gray-900">{notif.title}</h4>
                    <p className="text-sm text-gray-600 mt-1">{notif.message}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {notif.createdAt ? new Date(notif.createdAt).toLocaleString() : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {notif.data?.listingId && (
                      <button
                        onClick={() => navigate(`/food/${notif.data.listingId}`)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        View
                      </button>
                    )}
                    {!isRead ? (
                      <button
                        onClick={() => markAsRead(id)}
                        className="px-3 py-1 rounded bg-gray-100 text-xs text-gray-700 hover:bg-gray-200"
                      >
                        Mark read
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400">✓ Read</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default Notifications;
