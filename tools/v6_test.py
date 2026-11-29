import asyncio, sys
from playwright.async_api import async_playwright
OUT="/home/claude/shots6/"
errs=[]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        schemes = ["light","dark"] if len(sys.argv)<2 else [sys.argv[1]]
        for scheme in schemes:
            ctx = await b.new_context(viewport={"width":1440,"height":900}, color_scheme=scheme); pg = await ctx.new_page()
            pg.on("console", lambda m: errs.append(f"{scheme} {m.text}") if m.type in ("error","warning") else None); pg.on("pageerror", lambda e: errs.append(f"{scheme} {e}"))
            await pg.goto("http://127.0.0.1:8899/"); await pg.wait_for_function("window.rolldex && rolldex.cy && rolldex.cy.nodes().length>0"); await pg.wait_for_timeout(1200)
            print(scheme, "nodes", await pg.evaluate("rolldex.cy.nodes('.ent').length"), "edges", await pg.evaluate("rolldex.cy.edges().length"))
            await pg.screenshot(path=OUT+f"{scheme}_01_map.png")
            for v in ["chains","athletes","matrix"]:
                await pg.click(f"#view-switch button[data-view={v}]"); await pg.wait_for_timeout(600)
                await pg.screenshot(path=OUT+f"{scheme}_02_{v}.png")
            # matrix hover
            await pg.hover(".matrix td[data-r='3'][data-c='20']"); await pg.wait_for_timeout(300)
            await pg.screenshot(path=OUT+f"{scheme}_03_matrix_hover.png")
            print(" matrix sum:", (await pg.text_content(".mx-sum"))[:220])
            await pg.click("#mx-opp"); await pg.wait_for_timeout(400)
            print(" matrix no-opp:", (await pg.text_content(".mx-sum"))[:200])
            await pg.click("#mx-opp"); await pg.wait_for_timeout(300)
            await pg.click(".matrix td[data-r='30'][data-c='2']"); await pg.wait_for_timeout(1400)
            await pg.screenshot(path=OUT+f"{scheme}_04_matrix_click_path.png")
            print(" path:", (await pg.text_content("#path-result"))[:240])
            await pg.click("#path-close"); await pg.wait_for_timeout(300)
            # chain trace
            await pg.click("#view-switch button[data-view=chains]"); await pg.wait_for_timeout(400)
            await pg.click("#chain-body_lock [data-act=trace-chain]"); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=OUT+f"{scheme}_05_trace.png")
            print(" trace onpath:", await pg.evaluate("rolldex.cy.elements('.onpath').length"), "tmp:", await pg.evaluate("rolldex.cy.edges('.tmp').length"))
            await pg.click("#trace-bar .icon-btn"); await pg.wait_for_timeout(300)
            # athlete
            await pg.click("#view-switch button[data-view=athletes]"); await pg.wait_for_timeout(300)
            await pg.click(".roster [data-athlete=craig_jones]"); await pg.wait_for_timeout(400)
            await pg.screenshot(path=OUT+f"{scheme}_06_athlete.png")
            await pg.click(".ath-detail [data-open=inside_heel]"); await pg.wait_for_timeout(800)
            await pg.screenshot(path=OUT+f"{scheme}_07_athlete_details.png")
            await pg.click("#d-close"); await pg.wait_for_timeout(200)
            # node details with opp
            await pg.click("#view-switch button[data-view=graph]"); await pg.wait_for_timeout(800)
            await pg.evaluate("rolldex.cy.$id('side_dessous').emit('tap')"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=OUT+f"{scheme}_08_side_bottom.png")
            await pg.click("#d-close")
            await pg.click("#display-toggle"); await pg.check("input[name=opp]"); await pg.wait_for_timeout(1500); await pg.mouse.click(5,300)
            await pg.screenshot(path=OUT+f"{scheme}_09_opp_on.png")
            await pg.click("#display-toggle"); await pg.uncheck("input[name=opp]"); await pg.wait_for_timeout(1200); await pg.mouse.click(5,300)
            await pg.click("#view-switch button[data-view=list]"); await pg.wait_for_timeout(500)
            await pg.screenshot(path=OUT+f"{scheme}_10_list.png")
            await ctx.close()
        for w,h in [(1100,800),(1280,800)]:
            ctx = await b.new_context(viewport={"width":w,"height":h}); pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(f"{w} {e}"))
            await pg.goto("http://127.0.0.1:8899/"); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=OUT+f"w{w}_map.png")
            print(w, "topbar h", await pg.evaluate("document.querySelector('#topbar').offsetHeight"))
            await ctx.close()
        ctx = await b.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True, device_scale_factor=2); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(f"mobile {e}"))
        await pg.goto("http://127.0.0.1:8899/"); await pg.wait_for_timeout(1200)
        print("mobile topbar h", await pg.evaluate("document.querySelector('#topbar').offsetHeight"), "scrollW", await pg.evaluate("document.querySelector('#topbar').scrollWidth"))
        for v in ["graph","chains","athletes","matrix"]:
            await pg.click(f"#view-switch button[data-view={v}]"); await pg.wait_for_timeout(1000)
            await pg.screenshot(path=OUT+f"m_{v}.png")
        await b.close()
    print("errors:", errs or "none")
asyncio.run(main())
