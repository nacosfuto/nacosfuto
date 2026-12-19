import React, { useState, useEffect } from 'react';
import WebsiteAdminLayout from '../components/WebsiteAdminLayout';
import { 
  Camera, 
  Plus, 
  Trash2, 
  Star, 
  Check, 
  Search, 
  Edit3, 
  Eye, 
  Upload,
  AlertCircle,
  Link2
} from 'lucide-react';
import { MediaUpload, CloudinaryImage, CLOUDINARY_FOLDERS, deleteMedia } from '@nacos/media';
import { recordAdminAction } from '@nacos/supabase/adminAuth';
import { 
  supabase, 
  getGalleryItems, 
  saveGalleryItem, 
  deleteGalleryItem, 
  toggleGalleryFeatured, 
  fetchGalleryFromSupabase
} from '@nacos/supabase';
import AdminSaveButton from '../components/AdminSaveButton';
import { adminToast, getSafeErrorMessage } from '../utils/adminToast';

const AdminGallery = () => {
  const [items, setItems] = useState([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // New Item State
  const [newItemCaption, setNewItemCaption] = useState('');
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Campus Life');
  const [newItemFeatured, setNewItemFeatured] = useState(false);
  const [newItemImageUrl, setNewItemImageUrl] = useState('');
  const [isSavingNew, setIsSavingNew] = useState(false);

  // Edit Item State
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editCategory, setEditCategory] = useState('Campus Life');
  const [editFeatured, setEditFeatured] = useState(false);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editPublicId, setEditPublicId] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const loadGallery = (liveData) => {
    if (Array.isArray(liveData)) {
      setItems(liveData);
    } else {
      setItems(getGalleryItems());
    }
  };

  useEffect(() => {
    loadGallery();
    fetchGalleryFromSupabase().then((data) => loadGallery(data)).catch(() => {});

    const handleUpdate = () => {
      loadGallery();
    };
    window.addEventListener('nacos_website_gallery_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('nacos_website_gallery_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const showFeedback = (text, type = 'success') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 3500);
    if (type === 'error') {
      adminToast.error(text);
    } else if (type === 'success') {
      adminToast.success(text);
    } else {
      adminToast.info(text);
    }
  };

  const handleToggleFeatured = async (id) => {
    try {
      await toggleGalleryFeatured(id);
      showFeedback('Gallery featured status updated in database.');
    } catch (err) {
      showFeedback(getSafeErrorMessage(err, 'Failed to update featured status.'), 'error');
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.caption || item.title}" from the website gallery?`)) return;

    try {
      await deleteGalleryItem(item);

      await recordAdminAction('gallery_delete', 'gallery', item.cloudinary_public_id, {
        title: item.title
      });

      showFeedback('Photo removed from campus gallery and database.');
    } catch (err) {
      showFeedback(getSafeErrorMessage(err, 'Failed to remove photo from database.'), 'error');
    }
  };

  const handleUploadSuccess = async (uploadRes) => {
    try {
      const url = uploadRes?.secure_url || uploadRes?.url || '';
      const publicId = uploadRes?.public_id || uploadRes?.publicId || '';
      const newItem = {
        id: `gal-${Date.now()}`,
        title: newItemTitle || 'Campus Moment',
        caption: newItemCaption || 'FUTO Computing Community photo',
        image_url: url,
        cloudinary_public_id: publicId,
        category: newItemCategory,
        is_featured: newItemFeatured,
        created_at: new Date().toISOString()
      };

      await saveGalleryItem(newItem);

      await recordAdminAction('gallery_create', 'gallery', publicId, {
        caption: newItem.caption,
        category: newItem.category
      });

      setIsAddOpen(false);
      setNewItemTitle('');
      setNewItemCaption('');
      setNewItemImageUrl('');
      showFeedback('Photo published & synced with website gallery & Cloudinary!');
    } catch (err) {
      showFeedback(getSafeErrorMessage(err, 'Failed to save photo to gallery database.'), 'error');
    }
  };

  const handleAddByUrl = async (e) => {
    e.preventDefault();
    const trimmedUrl = newItemImageUrl.trim();
    if (!trimmedUrl) {
      showFeedback('Please enter a valid image URL or upload a photo.', 'error');
      return;
    }

    setIsSavingNew(true);
    try {
      const newItem = {
        id: `gal-${Date.now()}`,
        title: newItemTitle.trim() || 'Campus Moment',
        caption: newItemCaption.trim() || 'FUTO Computing Community photo',
        image_url: trimmedUrl,
        cloudinary_public_id: '',
        category: newItemCategory,
        is_featured: newItemFeatured,
        created_at: new Date().toISOString()
      };

      await saveGalleryItem(newItem);

      await recordAdminAction('gallery_create', 'gallery', newItem.id, {
        caption: newItem.caption,
        category: newItem.category,
        image_url: trimmedUrl
      });

      setIsAddOpen(false);
      setNewItemTitle('');
      setNewItemCaption('');
      setNewItemImageUrl('');
      showFeedback('Photo link published & synced with website gallery!');
    } catch (err) {
      showFeedback(getSafeErrorMessage(err, 'Failed to save photo link to gallery database.'), 'error');
    } finally {
      setIsSavingNew(false);
    }
  };

  const handleOpenEdit = (item) => {
    setEditItem(item);
    setEditTitle(item.title || '');
    setEditCaption(item.caption || '');
    setEditCategory(item.category || 'Campus Life');
    setEditFeatured(Boolean(item.is_featured));
    setEditImageUrl(item.image_url || item.src || '');
    setEditPublicId(item.cloudinary_public_id || item.publicId || '');
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editItem) return;

    setIsSavingEdit(true);
    try {
      const trimmedUrl = (editImageUrl || '').trim();
      const urlChangedFromOriginal = trimmedUrl !== (editItem.image_url || editItem.src || '').trim();
      const updatedItem = {
        ...editItem,
        title: editTitle || editItem.title,
        caption: editCaption || editItem.caption,
        category: editCategory,
        is_featured: editFeatured,
        image_url: trimmedUrl || editItem.image_url,
        cloudinary_public_id:
          editPublicId && !(urlChangedFromOriginal && editPublicId === (editItem.cloudinary_public_id || editItem.publicId || ''))
            ? editPublicId
            : '',
        updated_at: new Date().toISOString()
      };

      await saveGalleryItem(updatedItem);

      await recordAdminAction('gallery_update', 'gallery', updatedItem.cloudinary_public_id, {
        title: updatedItem.title,
        category: updatedItem.category
      });

      setIsEditOpen(false);
      setEditItem(null);
      showFeedback('Gallery photo details updated and synced across website!');
    } catch (err) {
      console.error('Error saving gallery item:', err);
      showFeedback(getSafeErrorMessage(err, 'Failed to update photo details.'), 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <WebsiteAdminLayout
      title="Campus Life Gallery Manager"
      subtitle="Curate the photo memories, student meetups, and academic milestones shown on the public website."
    >
      <div className="space-y-6">
        
        {/* Actions Bar */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 flex items-center justify-between">
          <div className="text-xs text-gray-500 dark:text-green-200/70">
            Showing <strong className="text-gray-900 dark:text-white">{items.length}</strong> active gallery photos
          </div>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Photo to Gallery
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div className="p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-green-50 dark:bg-green-950/40 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800/40">
            <Check className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Gallery Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl overflow-hidden bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 flex flex-col shadow-sm group hover:border-[#138601] transition-all"
            >
              <div className="relative aspect-[4/3] bg-gray-100 dark:bg-[#041801] overflow-hidden">
                <CloudinaryImage
                  src={item.image_url}
                  alt={item.caption}
                  preset="gallery_preview"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />

                <div className="absolute top-3 left-3 flex gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wide bg-black/75 text-white backdrop-blur">
                    {item.category}
                  </span>
                  {item.is_featured && (
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500 text-black flex items-center gap-1">
                      <Star className="w-3 h-3 fill-black" /> Featured
                    </span>
                  )}
                </div>

                <div className="absolute top-3 right-3 flex gap-1.5">
                  <button
                    type="button"
                    title={item.is_featured ? 'Remove from featured' : 'Mark as featured'}
                    onClick={() => handleToggleFeatured(item.id)}
                    className={`p-2 rounded-lg backdrop-blur cursor-pointer transition-colors ${
                      item.is_featured ? 'bg-amber-400 text-black' : 'bg-black/60 text-white hover:bg-black'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Edit Photo Details"
                    onClick={() => handleOpenEdit(item)}
                    className="p-2 rounded-lg bg-black/60 hover:bg-[#138601] text-white backdrop-blur cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete Photo"
                    onClick={() => handleDelete(item)}
                    className="p-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-white backdrop-blur cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between text-xs space-y-2">
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-[11px] text-gray-500 dark:text-green-200/70 mt-1 line-clamp-2">
                    {item.caption}
                  </p>
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-[#138601]/20 flex items-center justify-between text-[10px] text-gray-400 font-mono">
                  <span>{item.cloudinary_public_id}</span>
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add Modal */}
        {isAddOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#138601]/20 pb-3">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Add Photo to Campus Gallery
                </h3>
                <button onClick={() => setIsAddOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">✕</button>
              </div>

              <form onSubmit={handleAddByUrl} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Traditional Attire Day 2026"
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Detailed Caption</label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Describe this moment..."
                    value={newItemCaption}
                    onChange={(e) => setNewItemCaption(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Category</label>
                    <select
                      value={newItemCategory}
                      onChange={(e) => setNewItemCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40"
                    >
                      <option value="Campus Life">Campus Life</option>
                      <option value="Academics">Academics</option>
                      <option value="Culture">Culture</option>
                      <option value="Socials">Socials</option>
                      <option value="Tech Events">Tech Events</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 pt-6">
                    <input
                      type="checkbox"
                      id="featCheck"
                      checked={newItemFeatured}
                      onChange={(e) => setNewItemFeatured(e.target.checked)}
                      className="rounded text-[#138601]"
                    />
                    <label htmlFor="featCheck" className="font-semibold cursor-pointer">
                      Feature on Homepage
                    </label>
                  </div>
                </div>

                {/* Direct Image URL Input */}
                <div className="pt-1">
                  <label className="flex items-center gap-1.5 font-semibold mb-1">
                    <Link2 className="w-3.5 h-3.5 text-[#138601] dark:text-[#4bd043]" />
                    <span>Image URL (Optional direct link)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/photo.jpg"
                    value={newItemImageUrl}
                    onChange={(e) => setNewItemImageUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                  {newItemImageUrl.trim() && (
                    <div className="mt-2 relative aspect-[16/10] rounded-xl overflow-hidden bg-gray-100 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30">
                      <img
                        src={newItemImageUrl.trim()}
                        alt="URL Preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-gray-200 dark:border-[#138601]/20" />
                  <span className="px-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">or upload</span>
                  <div className="flex-grow border-t border-gray-200 dark:border-[#138601]/20" />
                </div>

                <div>
                  <MediaUpload
                    folder={CLOUDINARY_FOLDERS.GALLERY}
                    label="Upload Photo (Cloudinary CDN)"
                    aspectRatio="landscape"
                    previewPreset="gallery_preview"
                    onUploadSuccess={handleUploadSuccess}
                  />
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-gray-100 dark:border-[#138601]/20">
                  <button
                    type="button"
                    onClick={() => setIsAddOpen(false)}
                    className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <AdminSaveButton
                    loading={isSavingNew}
                    loadingText="Publishing..."
                    variant="primary"
                    disabled={!newItemImageUrl.trim()}
                  >
                    Publish via Link
                  </AdminSaveButton>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Modal */}
        {isEditOpen && editItem && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#138601]/20 pb-3">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Edit Photo Details
                </h3>
                <button onClick={() => { setIsEditOpen(false); setEditItem(null); }} className="text-gray-400 hover:text-gray-600">✕</button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
                {/* Photo Preview */}
                {editImageUrl && (
                  <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-gray-100 dark:bg-[#041801]">
                    <img
                      src={editImageUrl}
                      alt={editTitle || 'Preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold mb-1">Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Traditional Attire Day 2026"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Detailed Caption</label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Describe this moment..."
                    value={editCaption}
                    onChange={(e) => setEditCaption(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Category</label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                    >
                      <option value="Campus Life">Campus Life</option>
                      <option value="Academics">Academics</option>
                      <option value="Culture">Culture</option>
                      <option value="Socials">Socials</option>
                      <option value="Tech Events">Tech Events</option>
                      <option value="Sports">Sports</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 pt-6">
                    <input
                      type="checkbox"
                      id="editFeatCheck"
                      checked={editFeatured}
                      onChange={(e) => setEditFeatured(e.target.checked)}
                      className="rounded text-[#138601]"
                    />
                    <label htmlFor="editFeatCheck" className="font-semibold cursor-pointer">
                      Feature on Homepage
                    </label>
                  </div>
                </div>

                {/* Direct Image URL Input */}
                <div className="pt-1">
                  <label className="flex items-center gap-1.5 font-semibold mb-1">
                    <Link2 className="w-3.5 h-3.5 text-[#138601] dark:text-[#4bd043]" />
                    <span>Image URL (Direct Link)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/photo.jpg"
                    value={editImageUrl}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      setEditImageUrl(nextUrl);
                      if (nextUrl.trim() !== (editItem.image_url || editItem.src || '').trim()) {
                        setEditPublicId('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-300 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="pt-1">
                  <MediaUpload
                    folder={CLOUDINARY_FOLDERS.GALLERY}
                    label="Or Replace Photo (Upload)"
                    aspectRatio="landscape"
                    previewPreset="gallery_preview"
                    onUploadSuccess={(uploadRes) => {
                      const url = uploadRes?.secure_url || uploadRes?.url || '';
                      const publicId = uploadRes?.public_id || uploadRes?.publicId || '';
                      setEditImageUrl(url);
                      setEditPublicId(publicId);
                    }}
                  />
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-gray-100 dark:border-[#138601]/20">
                  <button
                    type="button"
                    onClick={() => { setIsEditOpen(false); setEditItem(null); }}
                    className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <AdminSaveButton
                    loading={isSavingEdit}
                    loadingText="Saving..."
                    variant="primary"
                  >
                    Save Changes
                  </AdminSaveButton>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </WebsiteAdminLayout>
  );
};

export default AdminGallery;
