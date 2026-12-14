import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Link2,
  Image as ImageIcon,
  Youtube,
  Quote,
  Undo2,
  Redo2,
  RemoveFormatting,
  Minus,
  Upload,
  Loader2,
  X,
  Check
} from 'lucide-react';
import { articleService } from '../../services/articleService';
import { buildSafeYouTubeEmbedUrl, isSafeHttpUrl, sanitizeArticleHtml } from '../../utils/articleUtils';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  titleHint?: string;
  placeholder?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  titleHint = 'artikel',
  placeholder = 'Tulis isi artikel berita secara lengkap di sini...'
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const isInternalChangeRef = useRef(false);

  // Link dialog state
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState('');

  // Image dialog state
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageTab, setImageTab] = useState<'upload' | 'url'>('upload');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [imageSize, setImageSize] = useState<'100%' | '75%' | '50%' | '33%'>('100%');
  const [imageAlign, setImageAlign] = useState<'left' | 'center' | 'right'>('center');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  // YouTube dialog state
  const [showYoutubeModal, setShowYoutubeModal] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeTitle, setYoutubeTitle] = useState('');
  const [youtubeCaption, setYoutubeCaption] = useState('');
  const [youtubeSize, setYoutubeSize] = useState<'100%' | '75%' | '50%'>('100%');
  const [youtubeAlign, setYoutubeAlign] = useState<'left' | 'center' | 'right'>('center');
  const [youtubeError, setYoutubeError] = useState('');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      return;
    }
    const sanitized = sanitizeArticleHtml(value || '');
    if (el.innerHTML !== sanitized) {
      el.innerHTML = sanitized;
    }
  }, [value]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && el.contains(savedRangeRef.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else if (sel && (!sel.rangeCount || !el.contains(sel.anchorNode))) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    isInternalChangeRef.current = true;
    onChange(el.innerHTML);
  };

  const runCommand = (command: string, arg?: string) => {
    restoreSelection();
    try {
      if (command.startsWith('justify')) {
        try {
          document.execCommand('styleWithCSS', false, 'true');
        } catch {}
      }
      document.execCommand(command, false, arg);
    } catch {
      // Fallback safely if browser blocks a command
    }
    emitChange();
    saveSelection();
  };

  const handleFormatBlock = (tag: 'H1' | 'H2' | 'H3' | 'P' | 'BLOCKQUOTE') => {
    runCommand('formatBlock', tag);
  };

  const handleOpenLinkModal = () => {
    saveSelection();
    const sel = window.getSelection();
    const selectedText = sel && sel.rangeCount > 0 ? sel.toString().trim() : '';
    setLinkText(selectedText);
    setLinkUrl('https://');
    setLinkError('');
    setShowLinkModal(true);
  };

  const handleInsertLink = () => {
    const trimmedUrl = linkUrl.trim();
    if (!isSafeHttpUrl(trimmedUrl)) {
      setLinkError('Masukkan URL yang valid (diawali https:// atau http://).');
      return;
    }
    restoreSelection();
    const sel = window.getSelection();
    const hasSelection = sel && sel.toString().trim().length > 0;
    const display = (linkText || trimmedUrl).trim();
    const escapedDisplay = display
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const escapedUrl = trimmedUrl.replace(/"/g, '&quot;');

    if (hasSelection && !linkText) {
      runCommand('createLink', trimmedUrl);
    } else {
      const html = `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer">${escapedDisplay}</a>`;
      runCommand('insertHTML', html);
    }
    setShowLinkModal(false);
  };

  const handleOpenImageModal = () => {
    saveSelection();
    setImageTab('upload');
    setImageUrl('');
    setImageAlt('');
    setImageCaption('');
    setImageSize('100%');
    setImageAlign('center');
    setImageError('');
    setShowImageModal(true);
  };

  const handleArticleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    setUploadingImage(true);
    try {
      const uploaded = await articleService.uploadArticleImage(file, 'content', titleHint);
      setImageUrl(uploaded.url);
      if (!imageAlt) {
        setImageAlt(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' '));
      }
    } catch (err: any) {
      setImageError(err?.message || 'Gagal mengunggah gambar ke Google Drive.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleInsertImage = () => {
    const cleanUrl = imageUrl.trim();
    if (!isSafeHttpUrl(cleanUrl)) {
      setImageError('Masukkan URL gambar yang valid atau unggah file gambar terlebih dahulu.');
      return;
    }
    const cleanAlt = (imageAlt.trim() || 'Ilustrasi artikel SATU HW')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const cleanCaption = imageCaption
      .trim()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const alignMargin =
      imageAlign === 'left'
        ? 'margin-left: 0; margin-right: auto;'
        : imageAlign === 'right'
          ? 'margin-left: auto; margin-right: 0;'
          : 'margin-left: auto; margin-right: auto;';

    const figureStyle = `width: ${imageSize}; max-width: 100%; display: block; ${alignMargin}`;
    const imgStyle = `width: 100%; max-width: 100%; display: block;`;

    const html = `<figure style="${figureStyle}"><img src="${cleanUrl.replace(/"/g, '&quot;')}" alt="${cleanAlt}" style="${imgStyle}" loading="lazy" referrerpolicy="no-referrer" />${
      cleanCaption ? `<figcaption style="text-align: ${imageAlign};">${cleanCaption}</figcaption>` : ''
    }</figure><p><br /></p>`;

    runCommand('insertHTML', html);
    setShowImageModal(false);
  };

  const handleOpenYoutubeModal = () => {
    saveSelection();
    setYoutubeUrl('');
    setYoutubeTitle('');
    setYoutubeCaption('');
    setYoutubeSize('100%');
    setYoutubeAlign('center');
    setYoutubeError('');
    setShowYoutubeModal(true);
  };

  const youtubeEmbedPreviewUrl = buildSafeYouTubeEmbedUrl(youtubeUrl);

  const handleInsertYoutube = () => {
    const safeEmbedUrl = buildSafeYouTubeEmbedUrl(youtubeUrl);
    if (!safeEmbedUrl) {
      setYoutubeError(
        'Masukkan link YouTube yang valid (contoh: https://www.youtube.com/watch?v=... atau https://youtu.be/...).'
      );
      return;
    }

    const cleanTitle = (youtubeTitle.trim() || `Video YouTube ${titleHint || 'Artikel SATU HW'}`)
      .slice(0, 150)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const cleanCaption = youtubeCaption
      .trim()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const alignMargin =
      youtubeAlign === 'left'
        ? 'margin-left: 0; margin-right: auto;'
        : youtubeAlign === 'right'
          ? 'margin-left: auto; margin-right: 0;'
          : 'margin-left: auto; margin-right: auto;';

    const figureStyle = `width: ${youtubeSize}; max-width: 100%; display: block; ${alignMargin}`;

    const html = `<figure class="article-video-figure" style="${figureStyle}"><div class="article-video-embed"><iframe src="${safeEmbedUrl}" title="${cleanTitle}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${
      cleanCaption ? `<figcaption style="text-align: ${youtubeAlign};">${cleanCaption}</figcaption>` : ''
    }</figure><p><br /></p>`;

    runCommand('insertHTML', html);
    setShowYoutubeModal(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      const safe = sanitizeArticleHtml(html);
      document.execCommand('insertHTML', false, safe);
      emitChange();
    }
  };

  const ToolbarBtn = ({
    onClick,
    title,
    children
  }: {
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      aria-label={title}
      className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
    >
      {children}
    </button>
  );

  const Divider = () => <span className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />;

  return (
    <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden focus-within:ring-2 focus-within:ring-teal-500/25 focus-within:border-teal-500 transition-all">
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Toolbar Rich Text Editor"
        className="flex flex-wrap items-center gap-0.5 p-2 bg-slate-50 border-b border-slate-200"
      >
        <ToolbarBtn onClick={() => runCommand('bold')} title="Tebal (Bold)">
          <Bold size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('italic')} title="Miring (Italic)">
          <Italic size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('underline')} title="Garis Bawah (Underline)">
          <Underline size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('strikeThrough')} title="Coret (Strikethrough)">
          <Strikethrough size={15} />
        </ToolbarBtn>

        <Divider />

        <ToolbarBtn onClick={() => handleFormatBlock('H1')} title="Heading 1">
          <Heading1 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => handleFormatBlock('H2')} title="Heading 2">
          <Heading2 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => handleFormatBlock('H3')} title="Heading 3">
          <Heading3 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => handleFormatBlock('P')} title="Paragraf Biasa">
          <Pilcrow size={15} />
        </ToolbarBtn>

        <Divider />

        <ToolbarBtn onClick={() => runCommand('justifyLeft')} title="Rata Kiri (Left)">
          <AlignLeft size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('justifyCenter')} title="Rata Tengah (Center)">
          <AlignCenter size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('justifyRight')} title="Rata Kanan (Right)">
          <AlignRight size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('justifyFull')} title="Rata Kanan-Kiri (Justify)">
          <AlignJustify size={15} />
        </ToolbarBtn>

        <Divider />

        <ToolbarBtn onClick={() => runCommand('insertUnorderedList')} title="Bullet List">
          <List size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('insertOrderedList')} title="Numbered List">
          <ListOrdered size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => handleFormatBlock('BLOCKQUOTE')} title="Kutipan (Blockquote)">
          <Quote size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('insertHorizontalRule')} title="Garis Pemisah Paragraf">
          <Minus size={15} />
        </ToolbarBtn>

        <Divider />

        <ToolbarBtn onClick={handleOpenLinkModal} title="Sisipkan Tautan (Link)">
          <Link2 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={handleOpenImageModal} title="Sisipkan Gambar (Upload Drive / URL)">
          <ImageIcon size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={handleOpenYoutubeModal} title="Sisipkan Video YouTube">
          <Youtube size={15} className="text-rose-600" />
        </ToolbarBtn>

        <Divider />

        <ToolbarBtn onClick={() => runCommand('undo')} title="Undo">
          <Undo2 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('redo')} title="Redo">
          <Redo2 size={15} />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => runCommand('removeFormat')} title="Hapus Format Teks">
          <RemoveFormatting size={15} />
        </ToolbarBtn>
      </div>

      {/* Editable Content Surface */}
      <div className="relative">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onBlur={saveSelection}
          onPaste={handlePaste}
          data-placeholder={placeholder}
          className="article-prose min-h-[320px] max-h-[560px] overflow-y-auto p-4 sm:p-5 outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none"
        />
      </div>

      {/* Link Modal */}
      {showLinkModal && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowLinkModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-slate-900">Sisipkan Tautan (Hyperlink)</h4>
              <button
                type="button"
                onClick={() => setShowLinkModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Teks Tautan</label>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Contoh: Situs Resmi HW Jateng"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">URL Tujuan</label>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => {
                    setLinkUrl(e.target.value);
                    setLinkError('');
                  }}
                  placeholder="https://satuhw.com"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
              {linkError && <p className="text-xs text-rose-600 font-medium">{linkError}</p>}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLinkModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleInsertLink}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} /> Sisipkan Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Insert Image Modal */}
      {showImageModal && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowImageModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-5 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-slate-900">Sisipkan Gambar ke Artikel</h4>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Source Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setImageTab('upload')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  imageTab === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload ke Google Drive
              </button>
              <button
                type="button"
                onClick={() => setImageTab('url')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  imageTab === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gunakan URL Gambar
              </button>
            </div>

            {imageTab === 'upload' ? (
              <div className="space-y-2.5">
                <label className="flex flex-col items-center justify-center gap-2 p-5 border-2 border-dashed border-slate-200 hover:border-teal-400 rounded-2xl bg-slate-50/70 cursor-pointer transition-colors text-center">
                  {uploadingImage ? (
                    <>
                      <Loader2 size={22} className="text-teal-600 animate-spin" />
                      <span className="text-xs font-semibold text-teal-700">Mengunggah gambar ke Google Drive...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={22} className="text-slate-500" />
                      <span className="text-xs font-semibold text-slate-700">
                        Klik untuk memilih gambar (JPG, PNG, WEBP, maks. 5MB)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Tersimpan di folder SATU_HW/ARTIKEL_BERITA/GAMBAR_ARTIKEL
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={handleArticleImageUpload}
                  />
                </label>
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">URL Gambar Eksternal</label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setImageError('');
                  }}
                  placeholder="https://example.com/foto-kegiatan.jpg"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
            )}

            {imageUrl && isSafeHttpUrl(imageUrl) && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                <img
                  src={imageUrl}
                  alt={imageAlt || 'Preview gambar artikel'}
                  referrerPolicy="no-referrer"
                  className="max-h-44 mx-auto rounded-lg object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Ukuran Gambar</label>
                <select
                  value={imageSize}
                  onChange={(e) => setImageSize(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                >
                  <option value="100%">Penuh (100%)</option>
                  <option value="75%">Besar (75%)</option>
                  <option value="50%">Sedang (50%)</option>
                  <option value="33%">Kecil (33%)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Perataan Gambar</label>
                <select
                  value={imageAlign}
                  onChange={(e) => setImageAlign(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                >
                  <option value="center">Tengah (Center)</option>
                  <option value="left">Rata Kiri (Left)</option>
                  <option value="right">Rata Kanan (Right)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Teks Alternatif (Alt Text)</label>
                <input
                  type="text"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Deskripsi singkat gambar untuk SEO"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Keterangan Gambar (Opsional)</label>
                <input
                  type="text"
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  placeholder="Dokumentasi kegiatan HW Jateng"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                />
              </div>
            </div>

            {imageError && <p className="text-xs text-rose-600 font-medium">{imageError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadingImage || !imageUrl.trim()}
                onClick={handleInsertImage}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} /> Sisipkan Gambar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Insert YouTube Video Modal */}
      {showYoutubeModal && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowYoutubeModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-5 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Youtube size={17} />
                </div>
                <div>
                  <h4 className="font-display font-bold text-sm text-slate-900">Sisipkan Video YouTube</h4>
                  <p className="text-[11px] text-slate-500">
                    Video akan tampil responsif (16:9) langsung di dalam isi artikel.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowYoutubeModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                aria-label="Tutup modal YouTube"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Link Video YouTube</label>
                <div className="relative">
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => {
                      setYoutubeUrl(e.target.value);
                      setYoutubeError('');
                    }}
                    placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                    className="w-full pl-3.5 pr-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                    autoFocus
                  />
                  {youtubeUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setYoutubeUrl('');
                        setYoutubeError('');
                      }}
                      aria-label="Hapus link YouTube"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Mendukung format YouTube Watch, youtu.be, Shorts, Live, dan Embed.
                </p>
              </div>

              {youtubeEmbedPreviewUrl ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 aspect-video">
                  <iframe
                    src={youtubeEmbedPreviewUrl}
                    title={youtubeTitle || 'Pratinjau Video YouTube'}
                    className="w-full h-full border-0 block"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              ) : (
                youtubeUrl.trim().length > 0 && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    Link belum dikenali sebagai URL video YouTube yang valid. Pastikan link berasal dari youtube.com atau youtu.be.
                  </p>
                )
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Ukuran Video</label>
                  <select
                    value={youtubeSize}
                    onChange={(e) => setYoutubeSize(e.target.value as '100%' | '75%' | '50%')}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                  >
                    <option value="100%">Penuh (100%)</option>
                    <option value="75%">Besar (75%)</option>
                    <option value="50%">Sedang (50%)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Perataan Video</label>
                  <select
                    value={youtubeAlign}
                    onChange={(e) => setYoutubeAlign(e.target.value as 'left' | 'center' | 'right')}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                  >
                    <option value="center">Tengah (Center)</option>
                    <option value="left">Rata Kiri (Left)</option>
                    <option value="right">Rata Kanan (Right)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Judul Video (Opsional)</label>
                  <input
                    type="text"
                    value={youtubeTitle}
                    onChange={(e) => setYoutubeTitle(e.target.value)}
                    placeholder="Contoh: Dokumentasi Pelatihan HW"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Keterangan Video (Opsional)</label>
                  <input
                    type="text"
                    value={youtubeCaption}
                    onChange={(e) => setYoutubeCaption(e.target.value)}
                    placeholder="Keterangan singkat di bawah video"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {youtubeError && <p className="text-xs text-rose-600 font-medium">{youtubeError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowYoutubeModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!youtubeEmbedPreviewUrl}
                onClick={handleInsertYoutube}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} /> Sisipkan Video
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
