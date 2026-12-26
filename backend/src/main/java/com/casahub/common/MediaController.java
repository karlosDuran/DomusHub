package com.casahub.common;

import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;

@RestController
@RequestMapping("/api/media")
public class MediaController {

    private final ImageStorageService imageStorageService;

    public MediaController(ImageStorageService imageStorageService) {
        this.imageStorageService = imageStorageService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImageStorageService.StoredImage upload(@RequestParam("file") MultipartFile file,
                                                  @RequestParam(value = "type", defaultValue = "general") String type) {
        return imageStorageService.store(file, type);
    }

    @GetMapping("/{type}/{ym}/{filename}")
    public ResponseEntity<Resource> serve(@PathVariable String type,
                                          @PathVariable String ym,
                                          @PathVariable String filename) {
        Resource resource = imageStorageService.load(type, ym, filename);
        MediaType mediaType = filename.toLowerCase().endsWith(".png")
                ? MediaType.IMAGE_PNG
                : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
                .body(resource);
    }
}
