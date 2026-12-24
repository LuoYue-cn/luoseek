const original=fetch;
globalThis.fetch=(url,opts)=>url==='https://api.tavily.com/search'?Response.json({results:[{title:'Result A',url:'https://example.org/',content:'source fact'}]}):original(url,opts)
