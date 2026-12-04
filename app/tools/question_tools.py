"""题库工具（白名单）。

模型只能调用这里注册的函数；检索由 `QuestionService` 走向量库，
`present_quiz` 是展示型工具——把题卡推给前端，答案不下发，用户作答后由模型判题。

返回值统一是 JSON 字符串（工具结果需要是文本）。
"""

import json
from typing import Any, List, Optional

from openjiuwen.core.foundation.tool import LocalFunction, tool

from app.services.question_service import QuestionService


def _dumps(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, default=str)


def make_question_tools(service: QuestionService) -> List[LocalFunction]:
    """把题库检索与题卡展示包装成模型可调用的工具。"""

    async def search_questions(query: str, subject: str = "", limit: int = 5) -> str:
        """在医学考试题库中按语义检索题目，返回题干、选项、答案与解析。

        适用场景：用户明确要求刷题/出题/「考考我」时找配套真题。
        讲解知识点时不要主动检索出题（用户没要求就别调用本工具）。
        本工具只服务于“出题/刷题”：用户问检查、治疗、用药、症状、护理这类知识问题时，
        不要调用——那类问题用图谱事实与自身医学知识回答。
        拿到题目后如需向用户提问，挑质量最高的一道交给 present_quiz 展示。

        Args:
            query: 检索词，用知识点或题面关键词（如「高血压 降压药物选择」）。
            subject: 可选，限定学科（如「内科」「护理学」「药学」），留空搜全库。
            limit: 返回条数，默认 5，最大 10。

        Returns:
            JSON 字符串：questions 为题目列表（stem/options/answer/analysis/subject/score），
            score 越大越相关；为空说明题库中没有相近题目。
        """
        return _dumps(service.search(query, subject or None, limit))

    async def present_quiz(
        stem: str,
        options: Optional[List[str]] = None,
        subject: str = "",
        source: str = "",
        answer: str = "",
    ) -> str:
        """把一道题加入「互动答题卡」展示给用户作答（选择题或问答题均可）。

        题目可以取自 search_questions 的真题，也可以由你按讲过的知识点自行命题；
        题库里没有合适真题、或你想考的东西题库覆盖不到时，直接自拟即可。

        题型由 options 决定：传了选项就是单选题（用户在题卡上点选提交）；
        不传 options 就是问答题（用户在题卡上写答案提交）。
        问答题要保证题目本身信息完整、答案能用一两句话讲清，不要出需要长篇论述的题。

        **一组多题**：同一轮里连续调用本工具多次，就会合并成一张多题答题卡
        （一次最多 5 道），用户答完所有题后一次性提交。用户说“出 3 道题 / 多出几道 /
        来一组练习”时按数量调用；只说“出一道题/考考我”就只调用一次。
        这些题可以同时包含选择题与问答题。

        纪律：调用本工具后用一两句话过渡并结束本轮，不要自己公布答案；
        用户提交作答后再逐题判对错、讲答案。

        Args:
            stem: 题干（取自检索结果时原样传入；自拟时自己写清题意）。
            options: 选项列表，选填。传入则出单选题，需带字母前缀（如 ["A. …", "B. …"]），最多 8 个；
                留空则出问答题。
            subject: 可选，题目所属学科（自拟时可不填）。
            source: 可选，来源标注：真题填 question_bank，自拟留空（自动记为自拟）。
            answer: 可选，正确选项字母（如 "D"）。取自真题时**务必传这道题的标准答案**
                （search_questions 结果里的 answer 字段），用于练习记录自动判题；
                自拟题可不传。该值只在服务端比对，不会展示给用户。

        Returns:
            JSON 字符串：displayed=true 表示题卡已推送；group_size 是当前这组题的数量。
        """
        return _dumps(service.present_quiz(stem, options, subject, source, answer))

    return [
        tool(search_questions, name="search_questions"),
        tool(present_quiz, name="present_quiz"),
    ]


__all__ = ["make_question_tools"]
