---
layout: learning
title: 使用与隐私说明
description: 查看 Allen 智学资源来源、学习记录的保存方式和本机诊断设置。
permalink: /terms/
diagnostics: help
---
<main class="allen-container allen-inner-main study-page" id="main" tabindex="-1">
  <header class="allen-page-heading"><h1>使用与隐私说明</h1></header>
  <div class="allen-prose allen-usage">
    <h2>学习资源</h2>
    <p>历年真题页链接到考试局原站，公开范围以发行方为准。专题原创题可用于日常练习；实验室的图像或数值演示可以帮助提出猜想，也需结合定义和推导。</p>
    <h2 id="learning-data">学习记录和作业</h2>
    <p>练习、错题、学习计划、收藏、游戏偏好和小测等保存在此浏览器的站点存储中。学校作业的教师名单、答卷和成绩也仅保存在使用它们的浏览器，作业文件不带名单。网站没有账号同步。老师发送作业文件、学生返还答卷时，请使用你们既有的私下渠道。匿名编号仍可能在班级内指向个人，请妥善保管导出的答卷、教师备份与成绩 CSV。</p>
    <p>在<a href="{{ '/study/#backup' | relative_url }}">学习台</a>导出学习备份，在<a href="{{ '/classroom/#teacher' | relative_url }}">教师台</a>单独备份班级数据。清除当前域名的站点数据会清除浏览器里的这些记录；请先备份。教师作业适合练习与诊断，提交时间来自学生设备。</p>
    <h2 id="diagnostics">本机错误和访问统计</h2>
    <p>默认关闭。开启后，本浏览器只按日期和页面类别汇总访问次数、出现脚本错误的页面数。最多保留最近 28 个自然日。汇总不保存网址、搜索词、姓名、作答、错误消息或错误堆栈。班级作业页和内容编辑页不纳入汇总。可以按需下载或删除，本站不会上传此汇总。</p>
    <div class="study-actions" data-diagnostics hidden>
      <label><input type="checkbox"> 启用本机统计</label>
      <button type="button" class="study-minor" data-diagnostics-export>下载统计 JSON</button>
      <button type="button" class="study-minor" data-diagnostics-clear>删除本机统计</button>
      <span role="status"></span>
    </div>
    <p>站点通过 GitHub Pages 提供网页，外部链接由各自服务提供。</p>
    <h2>联系 Allen</h2>
    <p>如发现题目、公式或真题链接有误，欢迎<a href="mailto:{{ site.author.email | escape }}">邮件反馈</a>。</p>
  </div>
</main>
