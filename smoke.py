from playwright.sync_api import sync_playwright
import json, time
import subprocess, tempfile, os, threading, http.server

class Mock(http.server.BaseHTTPRequestHandler):

    calls = 0
    def do_POST(self):
        payload=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        Mock.calls += 1
        assert payload['stream']
        if payload['messages'][-1]['content']=='empty':
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.end_headers()
            self.wfile.write(b'data: [DONE]\n\n')
            self.wfile.flush()
            time.sleep(6)
            return
        if payload['messages'][-1]['content']=='slow':
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.end_headers()
            self.wfile.write(b'data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')
            self.wfile.flush()
            time.sleep(2)
            return
        if payload['model']=='mock':
            assert not any('<outline>' in m['content'] for m in payload['messages'])
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.end_headers()
            delta={'reasoning_content':'hidden-trace','content':'<think>hidden-reason</think><outline>hidden-summary</outline>NormalAnswer'}
            self.wfile.write(('data: '+json.dumps({'choices':[{'delta':delta}]})+'\n\ndata: [DONE]\n\n').encode())
            return
        assert payload['model']=='deep' and payload['reasoning_effort']=='high'
        assert 'source fact' in payload['messages'][-1]['content']
        assert '<outline>' in payload['messages'][0]['content']
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        code = '<!DOCTYPE html>\n<html lang="zh-CN">\n' + ('  <p>test</p>\n' * 35) + '  <div>' + ('x'*180) + '</div>\n</html>'
        reply = 'MockSuccess\n\n```html\n' + code + '\n```'
        for part in ['<out','line>OutlineExample</out','line>']:
            self.wfile.write(('data: '+json.dumps({'choices':[{'delta':{'content':part}}]})+'\n\n').encode())
        self.wfile.flush()
        time.sleep(1.2)
        event = {"model":"HiddenMockModel","choices":[{"delta":{"content":reply}}]}
        self.wfile.write(('data: '+json.dumps(event)+'\n\ndata: [DONE]\n\n').encode())

s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Mock)
threading.Thread(target=s.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
    proc = subprocess.Popen(['node','--import','./tests/mock-search.mjs','server.mjs'], env=dict(os.environ, HOST='127.0.0.1', SECURE_COOKIE='0', DATA_DIR=d, PORT='0', SETUP_TOKEN='test'), stdout=subprocess.PIPE)
    try:
        proc.stdout.readline()
        url = 'http://127.0.0.1:' + proc.stdout.readline().decode().split()[-1]
        b = pw.webkit.launch()
        p = b.new_page()
        p.set_default_timeout(4000)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('response', lambda r: print(r.status, r.url) if '/api/' in r.url else None)
        p.goto(url)
        assert p.url == url + '/install'
        p.get_by_label('站点名称').fill('InitialSite')
        for placeholder, value in [('粘贴 Setup token', 'test'), ('请输入用户名', 'owner'), ('请输入密码', 'testing123'), ('请再次输入密码', 'testing123')]:
            p.get_by_placeholder(placeholder, exact=True).fill(value)
        p.locator('button[type=submit]').click()
        p.wait_for_url(url + '/admin')
        p.get_by_text('InitialSite 管理后台').wait_for()
        p.get_by_text('用户与用量',exact=True).click()
        p.get_by_role('button',name='创建用户').click()
        dialog=p.locator('dialog')
        dialog.locator('[name=username]').fill('sample')
        for field in ['password','confirm']:
            dialog.locator('[name='+field+']').fill('password123')
        dialog.get_by_text('确认创建').click()
        row=p.locator('tr').filter(has_text='sample')
        row.get_by_text('修改密码').click()
        for field in ['password','confirm']:
            dialog.locator('[name='+field+']').fill('updated123')
        dialog.get_by_text('保存密码').click()
        row.get_by_text('删除用户').click()
        dialog.get_by_text('确认删除').click()
        row.wait_for(state='detached')
        p.get_by_text('接口与模型',exact=True).click()
        p.get_by_placeholder('https://api.deepseek.com/v1').fill('http://127.0.0.1:' + str(s.server_port))
        for label in ['Alpha','Beta']:
            field=p.get_by_placeholder('添加自定义展示名称')
            field.fill(label)
            field.press('Enter')
        p.locator('#normal-effort').fill('low')
        p.locator('#reasoning-effort').fill('high')
        p.get_by_placeholder('如 deepseek-chat', exact=True).fill('mock')
        p.get_by_placeholder('如 deepseek-reasoner').fill('deep')
        p.get_by_label('Tavily API Key').fill('fake')
        p.get_by_text('保存配置', exact=True).click()
        p.get_by_text('配置已保存并生效').wait_for()
        p.get_by_text('返回对话').click()
        p.set_viewport_size({'width':375,'height':812})
        p.get_by_label('选择展示名称').select_option('Beta')
        assert p.evaluate('document.documentElement.scrollWidth')==375
        p.get_by_text('深度思考',exact=True).click()
        p.get_by_text('联网搜索',exact=True).click()
        first='请帮我写一段关于春天的故事🌸还有更多内容。'
        p.locator('textarea').first.fill(first)
        p.keyboard.press('Enter')
        glow=p.get_by_text('正在思考',exact=True)
        glow.wait_for()
        p.wait_for_function("""() => {
          const e=document.querySelector('.ls-thinking-glow');
          return e && getComputedStyle(e).animationName==='ls-thinking-light';
        }""")
        p.get_by_text('OutlineExample',exact=True).wait_for()
        assert '回答思路摘要' not in p.locator('body').inner_text()
        p.get_by_text('MockSuccess').first.wait_for()
        p.wait_for_function("async () => {\n    const chats = await (await fetch('/api/chats')).json()\n    if (!chats.length) return false\n    const chat = await (await fetch('/api/chats/' + chats[0].id)).json()\n    return chat.messages.some(m => m.content.startsWith('MockSuccess'))\n  }")
        assert p.request.get(url+'/api/chats').json()[0]['title']==first[:15]
        assert Mock.calls==1
        assert p.get_by_text('OutlineExample',exact=True).count()==0
        p.get_by_text('已思考（用时',exact=False).first.click()
        p.get_by_text('OutlineExample',exact=True).wait_for()
        assert '回答思路摘要' not in p.locator('body').inner_text()
        assert p.request.get(url + '/assets/missing.js').status == 404
        p.locator('summary').filter(has_text='Tavily').click()
        p.get_by_text('1. Result A').wait_for()
        assert p.locator('header').first.bounding_box()['y'] == 0
        block=p.locator('.md-code-block pre > code').first
        geometry=block.evaluate("""e => {
          const first=e.querySelector('.hljs-meta') || e.firstElementChild;
          return [getComputedStyle(e).display,first.getBoundingClientRect().top-e.getBoundingClientRect().top,
            e.parentElement.scrollWidth>e.parentElement.clientWidth,
            e.lastElementChild.getBoundingClientRect().top-first.getBoundingClientRect().top];
        }""")
        print('code layout',geometry)
        assert geometry[0]=='block' and abs(geometry[1])<8 and geometry[2] and geometry[3]>550
        assert block.text_content().count('  <p>test</p>')==35
        assert 'HiddenMockModel' not in p.locator('body').inner_text()
        p.get_by_text('深度思考',exact=True).click()
        p.get_by_text('联网搜索',exact=True).click()
        p.locator('textarea').first.fill('normal')
        p.keyboard.press('Enter')
        p.get_by_text('NormalAnswer',exact=True).wait_for()
        p.wait_for_function('''async () => {
          const c=(await (await fetch('/api/chats')).json())[0];
          const data=await (await fetch('/api/chats/'+c.id)).json();
          const last=data.messages.at(-1);
          return last.content==='NormalAnswer' && !last.reasoning && !last.usedReasoning;
        }''')
        assert p.get_by_text('已思考（用时',exact=False).count()==1
        assert 'hidden-' not in p.locator('body').inner_text()
        assert Mock.calls==2
        assert p.request.get(url+'/api/chats').json()[0]['title']==first[:15]
        p.set_viewport_size({'width':1280,'height':820})
        p.get_by_title('重命名',exact=True).first.click()
        title=p.locator('.ls-chat-item input')
        title.fill('Renamed')
        title.press('Enter')
        p.get_by_title('Renamed',exact=True).wait_for()
        p.get_by_text('开启新对话',exact=True).first.click()
        p.locator('textarea').first.fill('slow')
        p.keyboard.press('Enter')
        p.get_by_text('partial',exact=True).wait_for()
        p.get_by_title('停止生成',exact=True).click()
        p.get_by_title('重新生成',exact=True).last.click()
        p.get_by_text('partial',exact=True).wait_for()
        row=p.locator('.ls-chat-item').filter(has_text='slow')
        row.get_by_title('删除',exact=True).click()
        p.get_by_title('确认删除',exact=True).click()
        row.wait_for(state='detached')
        p.get_by_title('Renamed',exact=True).click()
        p.get_by_text('NormalAnswer',exact=True).wait_for()
        p.wait_for_timeout(250)
        remaining=p.request.get(url+'/api/chats').json()
        assert len(remaining)==1 and remaining[0]['title']=='Renamed'
        p.get_by_text('开启新对话',exact=True).first.click()
        p.locator('textarea').first.fill('empty')
        p.keyboard.press('Enter')
        p.get_by_text('模型未返回正文',exact=False).wait_for(timeout=3500)
        p.wait_for_function('''async () => {
          const c=(await (await fetch('/api/chats')).json()).find(c=>c.title==='empty');
          return c && (await (await fetch('/api/chats/'+c.id)).json()).messages.length===2;
        }''')
        chat_id=remaining[0]['id']
        p.evaluate('''id => {
          const fetchOriginal=window.fetch;
          window.fetch=async (url,init) => {
            const response=await fetchOriginal(url,init);
            if (url==='/api/chats/'+id && init.method==='GET') await new Promise(r=>setTimeout(r,600));
            return response;
          };
        }''',chat_id)
        p.get_by_title('Renamed',exact=True).click()
        p.get_by_title('empty',exact=True).click()
        p.wait_for_timeout(800)
        assert p.locator('header').inner_text().strip()=='empty'
        assert p.get_by_text('模型未返回正文',exact=False).is_visible()
        row=p.locator('.ls-chat-item').filter(has_text='empty')
        row.get_by_title('删除',exact=True).click()
        p.get_by_title('确认删除',exact=True).click()
        row.wait_for(state='detached')
        print('empty response and delayed navigation passed')
        print('rename, stop, retry, delete during generation passed')
        print('glow, timing, and normal mode passed')
        proc.terminate()
        proc.wait()
        proc = subprocess.Popen(['node','--import','./tests/mock-search.mjs','server.mjs'], env=dict(os.environ, HOST='127.0.0.1', SECURE_COOKIE='0', DATA_DIR=d, PORT='0', SETUP_TOKEN='test'), stdout=subprocess.PIPE)
        url = 'http://127.0.0.1:' + proc.stdout.readline().decode().split()[-1]
        assert p.request.get(url + '/install').status == 404
        assert p.request.post(url + '/api/setup', data={}).status == 404
        assert p.request.get(url + '/api/session').json()['settings']['siteName'] == 'InitialSite'
        assert p.request.get(url + '/api/session').json()['settings']['models'] == ['Alpha','Beta']
        assert len(p.request.get(url + '/api/chats').json()) == 1
        assert p.request.get(url+'/api/admin/config').json()['reasoningEffort']=='high'
        assert p.request.get(url+'/api/admin/config').json()['normalEffort']=='low'
        p.goto(url)
        p.get_by_title('Renamed',exact=True).wait_for()
        p.context.clear_cookies()
        p.get_by_title('Renamed',exact=True).click()
        p.get_by_placeholder('请输入用户名',exact=True).wait_for()
        print('restart and expired session passed')
        assert not errors, errors
        b.close()
    finally:
        proc.terminate()
        proc.wait()
        s.shutdown()
