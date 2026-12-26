package com.casahub.common;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaForwardController {

    @GetMapping(value = {
            "/{path:^(?!api|assets|icons|manifest\\.webmanifest|sw\\.js|workbox-.*|favicon.*|index\\.html)[^\\.]*}",
            "/{path:^(?!api|assets|icons)[^\\.]*}/{sub:[^\\.]*}",
            "/{path:^(?!api|assets|icons)[^\\.]*}/{sub:[^\\.]*}/{leaf:[^\\.]*}"
    })
    public String forward() {
        return "forward:/index.html";
    }
}
