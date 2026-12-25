"""The Claude arm's system text asks for a Tug / Flip and bans a markdown pipe table (TUG-VIEW.md, TABLE-RENDER.md Fix A): the views block rides in
the cached system block of every explain prompt (any item with a figure context), and the EDITOR pass carries the same ban."""
import hashlib
import os
import subprocess
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.SERVER_DIR)
from http_server import serve  # noqa: E402


class PromptViews(unittest.TestCase):
    def system_text(self):
        return serve.PROMPT_V4 + serve.V4_FIG_FIXED          # the cached system block of every item with a figure context (serve._v4_claude_system)

    def test_system_block_has_tug_no_flip_and_the_pipe_ban(self):
        t = self.system_text()
        self.assertIn("Tug(", t)
        self.assertNotIn("Flip", t, "the model is no longer asked for a Flip (Nov 26)")
        self.assertIn("Never a markdown pipe table", t)

    def test_tug_is_the_first_pick_row_and_the_table_example_is_not_first(self):
        v = serve.V4_VIEWS
        self.assertLess(v.index("a Tug, one row per pull"), v.index("their value vs the right one: a Table"))
        self.assertLess(v.index("a Tug, one row per pull"), v.index("a stepper, one pass per step"), "Tug leads the pick list")

    def test_no_dollar_in_the_view_examples(self):
        ex = serve.V4_VIEWS.split("Examples:")[1].split("Numbers in a view")[0]
        self.assertNotIn("$", ex, "inside a view: plain symbols, no $")

    def test_editor_carries_the_ban(self):
        self.assertIn("Never a markdown pipe table", serve.EDITOR)

    def test_off_prompt_equals_main(self):
        # FIG_DIAGRAM off (default): the model sees exactly main's (1adfcd4b) system prompt, byte for byte
        t = self.system_text()
        self.assertNotIn("Step.fig", t)
        self.assertEqual(hashlib.sha256(t.encode()).hexdigest(), "256cdbf432d4639c8eaebe8b42b3b4e61bd52005a7fba55b5bed8b6aad46999b")

    def test_on_prompt_teaches_step_fig(self):
        env = {**os.environ, "FIG_DIAGRAM": "1"}
        code = ("import sys; sys.path.insert(0, %r); from http_server import serve; "
                "sys.stdout.write(serve.V4_FIG_FIXED)" % paths.SERVER_DIR)
        out = subprocess.run([sys.executable, "-c", code], env=env, cwd=paths.REPO, capture_output=True, text=True, check=True).stdout
        self.assertIn("Step.fig", out)
        self.assertIn("fig?: Graph | Geometry | Doodle", out)
        self.assertIn("per-step figure", out)
        for name in ("all.md", "steps.md"):
            with open(os.path.join(paths.REPO, "shared", "openui", "prompt", name), encoding="utf-8") as f:
                self.assertNotIn("Step.fig", f.read(), name)


if __name__ == "__main__":
    unittest.main()
