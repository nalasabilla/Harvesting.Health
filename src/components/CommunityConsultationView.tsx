import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Heart,
  MessageSquare,
  Send,
  Shield,
  Stethoscope,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AUTUMN_ASSETS, PILLAR_META, formatRupiah } from '../lib/assets';
import {
  CommunityMember,
  CommunityPost,
  ConsultationMessage,
  ConsultationRecord,
  NutritionistProfile,
  PillarType,
  UserProfile,
} from '../types';

interface CommunityConsultationViewProps {
  user: UserProfile;
  onUserUpdated: () => Promise<void>;
}

interface CommunityPayload {
  posts: CommunityPost[];
  members: CommunityMember[];
  nutritionists: NutritionistProfile[];
  consultations: ConsultationRecord[];
}

export const CommunityConsultationView: React.FC<CommunityConsultationViewProps> = ({
  user,
  onUserUpdated,
}) => {
  const [payload, setPayload] = useState<CommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'semua' | 'mutual' | PillarType>('semua');
  const [feedback, setFeedback] = useState('');

  // Create Post Form
  const [showPostForm, setShowPostForm] = useState(false);
  const [postPillar, setPostPillar] = useState<PillarType>('diet');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [postPhoto, setPostPhoto] = useState<string>('');
  const [posting, setPosting] = useState(false);

  // Comment draft per post
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});

  // Mutual Reminder Modal/Draft
  const [remindTarget, setRemindTarget] = useState<CommunityMember | null>(null);
  const [remindMsg, setRemindMsg] = useState(
    'Semangat jaga streak hari ini! Jangan lupa catat laporan 4 pilar sehatmu.'
  );

  // Nutritionist Consultation Booking & Chat
  const [selectedNutritionistId, setSelectedNutritionistId] = useState<number>(0);
  const [consultTopic, setConsultTopic] = useState('');
  const [bookingConsult, setBookingConsult] = useState(false);
  const [activeConsult, setActiveConsult] = useState<ConsultationRecord | null>(null);
  const [messages, setMessages] = useState<ConsultationMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CommunityPayload>('/api/community');
      setPayload(res);
      if (res.nutritionists.length > 0 && selectedNutritionistId === 0) {
        setSelectedNutritionistId(res.nutritionists[0].id);
      }
      if (res.consultations.length > 0 && !activeConsult) {
        setActiveConsult(res.consultations[0]);
      }
    } catch (err: any) {
      setFeedback(err.message || 'Gagal memuat data komunitas.');
    } finally {
      setLoading(false);
    }
  }, [activeConsult, selectedNutritionistId]);

  useEffect(() => {
    loadCommunity();
  }, [loadCommunity]);

  const loadMessages = useCallback(async (consultationId: number) => {
    try {
      const res = await apiRequest<{ messages: ConsultationMessage[] }>(
        `/api/consultations/${consultationId}/messages`
      );
      setMessages(res.messages);
    } catch {
      // ignore error
    }
  }, []);

  useEffect(() => {
    if (activeConsult) {
      loadMessages(activeConsult.id);
    }
  }, [activeConsult, loadMessages]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPostPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    try {
      await apiRequest('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          pillar: postPillar,
          title: postTitle,
          content: postContent,
          is_anonymous: isAnonymous,
          photo_url: postPhoto || null,
        }),
      });
      setPostTitle('');
      setPostContent('');
      setPostPhoto('');
      setShowPostForm(false);
      setFeedback('Cerita komunitas berhasil diterbitkan.');
      await loadCommunity();
    } catch (err: any) {
      setFeedback(err.message || 'Gagal menerbitkan cerita.');
    } finally {
      setPosting(false);
    }
  };

  const handleToggleLike = async (postId: number) => {
    await apiRequest(`/api/community/posts/${postId}/like`, { method: 'POST' });
    await loadCommunity();
  };

  const handleAddComment = async (postId: number) => {
    const content = (commentDrafts[postId] || '').trim();
    if (!content) return;
    await apiRequest(`/api/community/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, is_anonymous: true }),
    });
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    await loadCommunity();
  };

  const handleToggleFollow = async (targetUserId: number) => {
    await apiRequest('/api/community/follow', {
      method: 'POST',
      body: JSON.stringify({ target_user_id: targetUserId }),
    });
    await loadCommunity();
  };

  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remindTarget) return;
    try {
      await apiRequest('/api/community/remind', {
        method: 'POST',
        body: JSON.stringify({
          target_user_id: remindTarget.id,
          message: remindMsg,
        }),
      });
      setFeedback(`Pengingat motivasi berhasil dikirim ke ${remindTarget.community_alias}.`);
      setRemindTarget(null);
    } catch (err: any) {
      setFeedback(err.message || 'Gagal mengirim pengingat.');
    }
  };

  const handleBookConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNutritionistId || !consultTopic.trim()) return;
    setBookingConsult(true);
    try {
      const res = await apiRequest<{ consultationId: number }>('/api/consultations', {
        method: 'POST',
        body: JSON.stringify({
          nutritionist_id: selectedNutritionistId,
          topic: consultTopic,
        }),
      });
      setConsultTopic('');
      setFeedback('Sesi konsultasi berbayar berhasil dibuat dan saldo komitmen disesuaikan.');
      await onUserUpdated();
      await loadCommunity();
      const updated = await apiRequest<CommunityPayload>('/api/community');
      const created = updated.consultations.find((c) => c.id === res.consultationId);
      if (created) setActiveConsult(created);
    } catch (err: any) {
      setFeedback(err.message || 'Gagal memesan konsultasi.');
    } finally {
      setBookingConsult(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsult || !chatDraft.trim()) return;
    await apiRequest(`/api/consultations/${activeConsult.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content: chatDraft }),
    });
    setChatDraft('');
    await loadMessages(activeConsult.id);
  };

  const mutualIds = new Set(
    (payload?.members || []).filter((m) => m.is_mutual).map((m) => m.id)
  );

  const visiblePosts = (payload?.posts || []).filter((p) => {
    if (filterMode === 'semua') return true;
    if (filterMode === 'mutual') return p.user_id === user.id || mutualIds.has(p.user_id);
    return p.pillar === filterMode;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e2de] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[#1b1c1a]">
          Komunitas & Konsultasi
        </h1>

        <button
          type="button"
          onClick={() => setShowPostForm(!showPostForm)}
          className="rounded-xl bg-[#56642b] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3e4c16] transition-colors cursor-pointer"
        >
          {showPostForm ? 'Tutup' : '+ Tulis Cerita'}
        </button>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#c6c8b8] bg-[#f5f3ef] px-4 py-3 text-sm text-[#1b1c1a]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-semibold text-[#56642b] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* New Post Composer */}
      {showPostForm && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#efeeea] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
              Bagikan Pengalaman Sehat
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#46483c] cursor-pointer">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="accent-[#56642b]"
              />
              <Shield className="h-3.5 w-3.5 text-[#56642b]" />
              <span>
                Tampilkan sebagai alias semi-anonim ({user.community_alias})
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46483c]">
                Pilar Terkait
              </label>
              <select
                value={postPillar}
                onChange={(e) => setPostPillar(e.target.value as PillarType)}
                className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2.5 text-sm focus:border-[#56642b] focus:outline-none"
              >
                {(['diet', 'exercise', 'sleep', 'water'] as PillarType[]).map((p) => (
                  <option key={p} value={p}>
                    {PILLAR_META[p].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#46483c]">
                Judul Cerita
              </label>
              <input
                type="text"
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Contoh: Berhasil menjaga hidrasi 2,2 L selama 5 hari berturut-turut"
                className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3.5 py-2.5 text-sm focus:border-[#56642b] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#46483c]">
              Isi Cerita / Refleksi
            </label>
            <textarea
              rows={3}
              required
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Ceritakan tantangan, strategi menu sehat, atau tips menjaga konsistensi Anda..."
              className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3.5 py-2.5 text-sm focus:border-[#56642b] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#e4e2de] bg-[#f5f3ef] px-3.5 py-2 text-xs font-semibold text-[#46483c] hover:bg-[#efeeea]">
                <Upload className="h-3.5 w-3.5 text-[#56642b]" />
                <span>Lampirkan Foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setPostPhoto(AUTUMN_ASSETS[postPillar])}
                className="text-xs font-medium text-[#56642b] underline cursor-pointer"
              >
                Gunakan foto tema pilar
              </button>
              {postPhoto && (
                <button
                  type="button"
                  onClick={() => setPostPhoto('')}
                  className="text-xs text-[#8b4c50] cursor-pointer"
                >
                  Hapus foto
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={posting}
              className="rounded-xl bg-[#56642b] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3e4c16] disabled:opacity-50 cursor-pointer"
            >
              {posting ? 'Menerbitkan...' : 'Terbitkan ke Komunitas'}
            </button>
          </div>
        </form>
      )}

      {/* Main Layout: 7 cols Feed + 5 cols Mutual Follow & Paid Nutritionist Consultation */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Semi-Anonymous Community Feed */}
        <section className="lg:col-span-7 space-y-5">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'semua', label: 'Semua Cerita' },
                { id: 'mutual', label: 'Lingkar Mutual' },
                { id: 'diet', label: 'Pola Makan' },
                { id: 'exercise', label: 'Olahraga' },
                { id: 'sleep', label: 'Tidur' },
                { id: 'water', label: 'Air Putih' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-[#56642b] text-white'
                    : 'border border-[#e4e2de] bg-[#ffffff] text-[#46483c] hover:bg-[#f5f3ef]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="h-48 rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6" />
          ) : visiblePosts.length === 0 ? (
            <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-8 text-center">
              <Users className="mx-auto h-7 w-7 text-[#76786b]" />
              <p className="mt-2 text-sm font-semibold text-[#1b1c1a]">
                Belum ada cerita
              </p>
            </div>
          ) : (
            visiblePosts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#efeeea] pb-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      {post.display_name}
                    </p>
                    <p className="text-[11px] text-[#76786b] tabular-nums">
                      {PILLAR_META[post.pillar].label} · Streak {post.author_streak} hari ·{' '}
                      {post.created_at.slice(0, 10)}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-[#56642b]">
                    {post.is_anonymous ? 'Mode Semi-Anonim' : 'Profil Publik'}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1b1c1a]">
                    {post.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#46483c]">
                    {post.content}
                  </p>
                </div>

                {post.photo_url && (
                  <div className="overflow-hidden rounded-xl border border-[#efeeea] bg-[#f5f3ef]">
                    <img
                      src={post.photo_url}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="max-h-64 w-full object-cover"
                    />
                  </div>
                )}

                <div className="flex items-center gap-4 border-t border-[#efeeea] pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                      post.liked_by_me ? 'text-[#8b4c50]' : 'text-[#46483c]'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${post.liked_by_me ? 'fill-[#8b4c50]' : ''}`}
                    />
                    <span className="tabular-nums">{post.likes_count} Dukungan</span>
                  </button>

                  <span className="inline-flex items-center gap-1.5 text-[#76786b] tabular-nums">
                    <MessageSquare className="h-4 w-4" />
                    <span>{post.comments.length} Komentar</span>
                  </span>
                </div>

                {/* Comments */}
                {post.comments.length > 0 && (
                  <div className="space-y-2 rounded-xl bg-[#fbf9f5] p-3">
                    {post.comments.map((c) => (
                      <div key={c.id} className="text-xs">
                        <span className="font-semibold text-[#1b1c1a]">
                          {c.author_alias}
                        </span>{' '}
                        <span className="text-[#46483c]">{c.content}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentDrafts[post.id] || ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder="Tulis dukungan anonim..."
                    className="flex-1 rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddComment(post.id)}
                    className="rounded-xl border border-[#e4e2de] bg-[#f5f3ef] px-3.5 py-2 text-xs font-semibold text-[#1b1c1a] hover:bg-[#efeeea] cursor-pointer"
                  >
                    Kirim
                  </button>
                </div>
              </article>
            ))
          )}
        </section>

        {/* Right: Mutual Follow + Paid Nutritionist Consultation */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Mutual Follow & Motivation Reminders */}
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5 space-y-4">
            <div className="border-b border-[#efeeea] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                Mutual Follow
              </h2>
            </div>

            {!payload || payload.members.length === 0 ? (
              <div className="rounded-xl bg-[#fbf9f5] p-5 text-center text-xs text-[#76786b]">
                Belum ada anggota lain.
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {payload.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#efeeea] bg-[#fbf9f5] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1b1c1a]">
                        {m.community_alias}{' '}
                        <span className="text-xs font-normal text-[#76786b]">
                          (@{m.username})
                        </span>
                      </p>
                      <p className="text-[11px] text-[#46483c] tabular-nums">
                        Fokus {PILLAR_META[m.focus_pillar]?.label || m.focus_pillar} · Streak{' '}
                        {m.streak_days}h · Health {m.health_bar}%
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {m.is_mutual && (
                        <button
                          type="button"
                          onClick={() => setRemindTarget(m)}
                          title="Kirim Pengingat Motivasi"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#d9eaa3] px-2.5 py-1.5 text-[11px] font-semibold text-[#3e4c16] hover:bg-[#c5dc7e] cursor-pointer"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                          <span>Ingatkan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(m.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          m.i_follow
                            ? 'border border-[#e4e2de] bg-[#ffffff] text-[#46483c]'
                            : 'bg-[#56642b] text-white'
                        }`}
                      >
                        {m.is_mutual ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-[#56642b]" />
                            <span>Mutual</span>
                          </>
                        ) : m.i_follow ? (
                          <span>Mengikuti</span>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>{m.follows_me ? 'Ikuti Balik' : 'Ikuti'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {remindTarget && (
              <form
                onSubmit={handleSendReminder}
                className="rounded-xl border border-[#56642b]/30 bg-[#eef3df] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#3e4c16]">
                  <span>Kirim Pengingat ke {remindTarget.community_alias}</span>
                  <button
                    type="button"
                    onClick={() => setRemindTarget(null)}
                    className="text-[#8b4c50] cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
                <input
                  type="text"
                  value={remindMsg}
                  onChange={(e) => setRemindMsg(e.target.value)}
                  className="w-full rounded-lg border border-[#c6c8b8] bg-[#ffffff] px-3 py-2 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#56642b] py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Kirim Notifikasi Pengingat
                </button>
              </form>
            )}
          </div>

          {/* Paid Nutritionist Consultation */}
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5 space-y-4">
            <div className="border-b border-[#efeeea] pb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                Konsultasi Ahli Gizi
              </h2>
              <Stethoscope className="h-5 w-5 text-[#56642b]" />
            </div>

            {!payload || payload.nutritionists.length === 0 ? (
              <div className="rounded-xl bg-[#fbf9f5] p-5 text-center text-xs text-[#76786b]">
                Belum ada ahli gizi terdaftar.
              </div>
            ) : (
              <form onSubmit={handleBookConsultation} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46483c]">
                    Pilih Ahli Gizi Terdaftar
                  </label>
                  <select
                    value={selectedNutritionistId}
                    onChange={(e) => setSelectedNutritionistId(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                  >
                    {payload.nutritionists.map((n) => (
                      <option key={n.id} value={n.id}>
                        @{n.username} · {n.specialization || 'Nutrisi Klinis'} (
                        {formatRupiah(n.consultation_fee)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46483c]">
                    Topik Konsultasi
                  </label>
                  <input
                    type="text"
                    required
                    value={consultTopic}
                    onChange={(e) => setConsultTopic(e.target.value)}
                    placeholder="Contoh: Penyusunan menu defisit kalori tanpa kehilangan massa otot"
                    className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={bookingConsult}
                  className="w-full rounded-xl bg-[#56642b] py-2.5 text-xs font-semibold text-white hover:bg-[#3e4c16] disabled:opacity-50 cursor-pointer"
                >
                  {bookingConsult ? 'Memproses...' : 'Pesan Sesi Konsultasi Berbayar'}
                </button>
              </form>
            )}

            {/* Active Consultation Chat */}
            {payload && payload.consultations.length > 0 && (
              <div className="border-t border-[#efeeea] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1b1c1a]">
                    Ruang Chat Konsultasi
                  </span>
                  <select
                    value={activeConsult?.id || ''}
                    onChange={(e) => {
                      const found = payload.consultations.find(
                        (c) => c.id === Number(e.target.value)
                      );
                      if (found) setActiveConsult(found);
                    }}
                    className="rounded-lg border border-[#e4e2de] bg-[#fbf9f5] px-2 py-1 text-[11px]"
                  >
                    {payload.consultations.map((c) => (
                      <option key={c.id} value={c.id}>
                        @{c.nutritionist_username} — {c.topic.slice(0, 24)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl bg-[#fbf9f5] p-3">
                  {messages.map((msg) => {
                    const isMe = msg.sender_id === user.id;
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl px-3 py-2 text-xs ${
                          isMe
                            ? 'ml-6 bg-[#56642b] text-white'
                            : 'mr-6 border border-[#e4e2de] bg-[#ffffff] text-[#1b1c1a]'
                        }`}
                      >
                        <p className="text-[10px] opacity-80 font-semibold">
                          {msg.sender_label}
                        </p>
                        <p className="mt-0.5">{msg.content}</p>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Ketik pesan konsultasi..."
                    className="flex-1 rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#56642b] text-white cursor-pointer"
                    aria-label="Kirim pesan"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
