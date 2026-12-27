---
layout: learning
permalink: /
title: 把数学讲明白，让学习更有趣
description: Allen智学，面向国际课程的数学、物理和统计学学习空间。查官方真题、练考点、做考前自测，探索交互实验。
author_profile: false
home_opening: true
redirect_from:
  - /about/
  - /about.html
---
<main id="main" class="allen-home">
  <section class="allen-hero home-hero" aria-labelledby="home-title">
    <div class="allen-container allen-hero-grid">
      <div class="home-hero-copy">
        <p class="home-subjects">数学 · 物理 · 统计学</p>
        <h1 id="home-title">把数学讲明白，<br><em>让学习更有趣。</em></h1>
        <p class="home-intro">按课程、考点或试卷代码，找到适合你的练习、官方真题和交互实验。</p>
        {% include allen-search-form.html %}
      </div>
      <figure class="allen-hero-visual home-visual home-visual-frame">
          <img src="{{ '/images/discussys.png' | relative_url }}" alt="学生围坐在黑板旁讨论数学问题" width="1024" height="546" fetchpriority="high">
          <figcaption>
            <a href="{{ '/year-archive/' | relative_url }}">数学实验室 <span>{{ site.data.math_studio.experiments.size }} 个实验</span></a>
            <a href="{{ '/physics-lab/' | relative_url }}">物理实验室 <span>{{ site.data.physics_studio.experiments.size }} 个实验</span></a>
          </figcaption>
      </figure>
    </div>
  </section>

  <section class="allen-container home-continue" data-home-continue aria-labelledby="continue-title"
    data-practice-url="{{ '/practice/' | relative_url }}" data-quiz-url="{{ '/quiz/' | relative_url }}"
    data-review-url="{{ '/portfolio/#mistake-review' | relative_url }}" hidden>
    <h2 id="continue-title">接着学</h2>
    <ul class="home-continue-list" data-home-progress></ul>
    <script type="application/json" data-home-catalog>
      {
        "practice": [
          {%- for topic in site.data.practice -%}
            {"id":{{ topic.id | jsonify }},"title":{{ topic.title | jsonify }},"itemIds":{{ topic.questions | map: 'id' | jsonify }}}
            {%- unless forloop.last -%},{%- endunless -%}
          {%- endfor -%}
        ],
        "quiz": [
          {%- for set in site.data.revision -%}
            {"id":{{ set.id | jsonify }},"title":{{ set.title | jsonify }}}
            {%- unless forloop.last -%},{%- endunless -%}
          {%- endfor -%}
        ]
      }
    </script>
  </section>

  <section class="allen-container home-section" id="resources" aria-labelledby="resources-title">
    <div class="home-section-head">
      <h2 id="resources-title">今天想学什么？</h2>
      <div class="allen-button-row">
        <a class="allen-button allen-button-outline allen-button-small" href="{{ '/routes/' | relative_url }}">按课程选路线</a>
        <a class="allen-text-link" href="{{ '/exam-reading/' | relative_url }}">审题训练</a>
        <a class="allen-text-link" href="{{ '/written/' | relative_url }}">解题训练</a>
        <a class="allen-text-link" href="{{ '/tasks/' | relative_url }}">打开学习任务</a>
      </div>
    </div>
    <div class="home-resource-grid">
      {% for item in site.data.learning.resources %}
      <a class="home-resource allen-{{ item.color }}" href="{{ item.url | relative_url }}">
        <span class="home-resource-icon">{% include allen-icon.html name=item.icon %}</span>
        <div>
          <h3>{{ item.title | escape }}</h3>
          <p>{{ item.description | escape }}</p>
        </div>
      </a>
      {% endfor %}
    </div>
    <div class="home-tool-features">
      <aside class="home-tool-feature home-paper-feature">
        <div>
          <h3>做完真题，找出失分原因</h3>
          <p>录入每题得分，找出该先重做的题，再把复做提醒存进错题本。</p>
        </div>
        <a class="allen-button allen-button-small" href="{{ '/paper-review/' | relative_url }}">打开真题复盘台</a>
      </aside>
      <aside class="home-tool-feature">
        <div>
          <h3>把实验读数画成图</h3>
          <p>粘贴两列数据，做直线拟合、查残差，再导出处理后的数据。</p>
        </div>
        <a class="allen-button allen-button-outline allen-button-small" href="{{ '/data-lab/' | relative_url }}">打开数据实验台</a>
      </aside>
    </div>
  </section>

  <section class="home-lab-wrap" id="math-lab" aria-labelledby="lab-title">
    <div class="allen-container home-section">
      <div class="home-section-head home-lab-head">
        <div>
          <h2 id="lab-title">让抽象的公式，变得看得见。</h2>
          <p>拖动参数，观察同一个公式怎样画出不同的图像。</p>
        </div>
      </div>
      {% include allen-lab.html %}
      <div class="home-lab-links">
        <a class="allen-button allen-button-outline" href="{{ '/year-archive/' | relative_url }}">更多数学实验</a>
        <a class="allen-button allen-button-outline" href="{{ '/physics-lab/' | relative_url }}">看物理动画实验</a>
      </div>
    </div>
  </section>

  <section class="allen-container home-section home-teacher" aria-labelledby="home-teacher-title">
    <img src="{{ site.author.avatar | prepend: '/images/' | relative_url }}" alt="Allen 的头像" width="104" height="104" loading="lazy">
    <div>
      <h2 id="home-teacher-title">认识 Allen</h2>
      <p>辅导数学、物理和统计学，也在这里分享课堂上用到的练习和实验。</p>
    </div>
    <div class="allen-button-row">
      <a class="allen-button allen-button-outline allen-button-small" href="{{ '/cv-json/' | relative_url }}">讲师介绍</a>
      <a class="allen-text-link" href="{{ '/images/wechat.png' | relative_url }}" data-wechat>微信联系</a>
    </div>
  </section>
</main>
