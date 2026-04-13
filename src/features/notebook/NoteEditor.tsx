import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "tiptap-markdown";
import { useEffect } from "react";

interface Props {
  initialMarkdown: string;
  onChange: (payload: { json: string; markdown: string }) => void;
  onEditorReady?: (editor: Editor) => void;
}

interface MarkdownStorage {
  getMarkdown: () => string;
}

export function NoteEditor({ initialMarkdown, onChange, onEditorReady }: Props) {
  const editor = useEditor({
    extensions: [StarterKit, Markdown],
    content: initialMarkdown,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => {
      const json = JSON.stringify(editor.getJSON());
      const storage = (editor.storage as unknown as Record<string, MarkdownStorage | undefined>)
        .markdown;
      const markdown = storage?.getMarkdown() ?? "";
      onChange({ json, markdown });
    },
  });

  useEffect(() => {
    if (editor && onEditorReady) {
      onEditorReady(editor);
    }
  }, [editor, onEditorReady]);

  useEffect(() => {
    return () => {
      editor?.destroy();
    };
  }, [editor]);

  return <EditorContent editor={editor} />;
}
