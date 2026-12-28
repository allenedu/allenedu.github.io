---
layout: learning
title: 学习导航
permalink: /sitemap/
redirect_from:
- /page-archive/
- /collection-archive/
- /categories/
- /tags/
- /talkmap/
---
<main class="allen-container allen-inner-main" id="main">
  <header class="allen-page-heading"><h1>学习导航</h1><p>按分类浏览，或<a class="allen-text-link" href="{{ '/search/' | relative_url }}">搜索课程、考点和试卷代码</a>。</p></header>
  <div class="allen-directory-grid">
    <section class="allen-directory"><h2>课程与复习</h2><a href="{{ '/routes/' | relative_url }}">课程学习路线</a><a href="{{ '/teaching/' | relative_url }}">浏览全部课程大纲</a>{% for course in site.teaching %}<a href="{{ course.url | relative_url }}">{{ course.title | escape }}</a>{% endfor %}<a href="{{ '/practice/' | relative_url }}">按课程做专题练习</a><a href="{{ '/#daily' | relative_url }}">每日一题 · 数学、物理与统计</a><a href="{{ '/exam-reading/' | relative_url }}">英文审题训练</a><a href="{{ '/written/' | relative_url }}">解题训练与步骤自评</a><a href="{{ '/tasks/' | relative_url }}">学习任务与自选组题</a><a href="{{ '/revision/' | relative_url }}">知识点与公式速查</a><a href="{{ '/quiz/' | relative_url }}">考前自测</a><a href="{{ '/publications/' | relative_url }}">历年真题与官方资源</a><a href="{{ '/paper-review/' | relative_url }}">真题复盘台</a><a href="{{ '/portfolio/' | relative_url }}">计时练习与错题复习</a></section>
    <section class="allen-directory"><h2>数学词汇</h2>{% assign vocabulary = site.talks | sort: 'order' %}{% for topic in vocabulary %}<a href="{{ topic.url | relative_url }}">{{ topic.title | escape }}<span>{{ topic.term_count }} 个词条</span></a>{% endfor %}</section>
    <section class="allen-directory"><h2>动手探索</h2><p>调节参数，用图像理解数学公式，用动画观察物理现象。</p><a href="{{ '/year-archive/' | relative_url }}">数学实验室 · {{ site.data.math_studio.experiments.size }} 个实验</a><a href="{{ '/physics-lab/' | relative_url }}">物理实验室 · {{ site.data.physics_studio.experiments.size }} 个实验</a><a href="{{ '/#math-lab' | relative_url }}">首页小实验</a><a href="{{ '/data-lab/' | relative_url }}">数据实验台</a><h2>关于这里</h2><a href="{{ '/cv-json/' | relative_url }}">认识 Allen</a><a href="{{ '/terms/' | relative_url }}">使用说明</a></section>
  </div>
</main>
