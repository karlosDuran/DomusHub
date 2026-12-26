package com.casahub.common;

import com.casahub.config.CasaHubProperties;
import net.coobird.thumbnailator.Thumbnails;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

@Service
public class ImageStorageService {

    private static final Set<String> ALLOWED_TYPES = Set.of("tasks", "receipts", "bills", "warranties", "general");
    private static final long MAX_BYTES = 15L * 1024 * 1024;

    private final Path uploadsRoot;
    private final int maxDimension;
    private final double jpegQuality;
    private final ZoneId zoneId;

    public ImageStorageService(CasaHubProperties props) {
        this.uploadsRoot = Path.of(props.storage().uploadsDir()).toAbsolutePath().normalize();
        this.maxDimension = Math.max(320, props.storage().maxDimension());
        this.jpegQuality = props.storage().jpegQuality();
        this.zoneId = ZoneId.of(props.timezone());
    }

    public StoredImage store(MultipartFile file, String category) {
        String normalizedType = normalizeCategory(category);
        if (file == null || file.isEmpty()) {
            throw new BusinessRuleException("EMPTY_FILE", "Selecciona una imagen válida.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new BusinessRuleException("FILE_TOO_LARGE", "La imagen supera los 15 MB permitidos.", HttpStatus.PAYLOAD_TOO_LARGE);
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new BusinessRuleException("READ_ERROR", "No se pudo leer la imagen subida.");
        }

        String detectedFormat = detectMagicFormat(bytes);
        if (detectedFormat == null) {
            throw new BusinessRuleException("INVALID_IMAGE_TYPE", "Formato no soportado. Usa JPG, PNG o WebP.");
        }

        BufferedImage decoded;
        try {
            decoded = ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException e) {
            throw new BusinessRuleException("CORRUPT_IMAGE", "La imagen está dañada o no es válida.");
        }
        if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) {
            throw new BusinessRuleException("CORRUPT_IMAGE", "No se pudo decodificar la imagen.");
        }

        String ym = YearMonth.now(zoneId).toString();
        String filename = UUID.randomUUID() + ".jpg";
        Path targetDir = uploadsRoot.resolve(normalizedType).resolve(ym).normalize();
        Path targetFile = targetDir.resolve(filename).normalize();

        if (!targetFile.startsWith(uploadsRoot)) {
            throw new BusinessRuleException("INVALID_PATH", "Ruta de destino inválida.");
        }

        try {
            Files.createDirectories(targetDir);
            var builder = Thumbnails.of(new ByteArrayInputStream(bytes))
                    .useExifOrientation(true)
                    .imageType(BufferedImage.TYPE_INT_RGB)
                    .outputFormat("jpg")
                    .outputQuality(jpegQuality);

            if (Math.max(decoded.getWidth(), decoded.getHeight()) > maxDimension) {
                builder.size(maxDimension, maxDimension).keepAspectRatio(true);
            } else {
                builder.scale(1.0);
            }

            builder.toFile(targetFile.toFile());

            BufferedImage saved = ImageIO.read(targetFile.toFile());
            long savedBytes = Files.size(targetFile);
            String relativePath = normalizedType + "/" + ym + "/" + filename;

            return new StoredImage(
                    relativePath,
                    "/api/media/" + relativePath,
                    savedBytes,
                    saved != null ? saved.getWidth() : decoded.getWidth(),
                    saved != null ? saved.getHeight() : decoded.getHeight(),
                    detectedFormat
            );
        } catch (IOException e) {
            throw new BusinessRuleException("STORAGE_ERROR", "Error al procesar y guardar la imagen.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public Resource load(String type, String ym, String filename) {
        if (!ALLOWED_TYPES.contains(type)
                || !ym.matches("^\\d{4}-\\d{2}$")
                || !filename.matches("^[a-zA-Z0-9._-]+$")) {
            throw new BusinessRuleException("INVALID_MEDIA_PATH", "Ruta de archivo inválida.", HttpStatus.BAD_REQUEST);
        }

        Path resolved = uploadsRoot.resolve(type).resolve(ym).resolve(filename).normalize();
        if (!resolved.startsWith(uploadsRoot) || !Files.isRegularFile(resolved)) {
            throw new NoSuchElementException("Imagen no encontrada.");
        }

        try {
            Resource resource = new UrlResource(resolved.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new NoSuchElementException("Imagen no disponible.");
            }
            return resource;
        } catch (MalformedURLException e) {
            throw new NoSuchElementException("Imagen no encontrada.");
        }
    }

    private String normalizeCategory(String category) {
        String c = (category == null || category.isBlank()) ? "general" : category.trim().toLowerCase();
        if (!ALLOWED_TYPES.contains(c)) {
            throw new BusinessRuleException("INVALID_CATEGORY", "Categoría de imagen no permitida: " + c);
        }
        return c;
    }

    static String detectMagicFormat(byte[] b) {
        if (b == null || b.length < 12) {
            return null;
        }
        // JPEG: FF D8 FF
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "JPEG";
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if ((b[0] & 0xFF) == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "PNG";
        }
        // WebP: RIFF....WEBP
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "WEBP";
        }
        return null;
    }

    public record StoredImage(
            String relativePath,
            String url,
            long sizeBytes,
            int width,
            int height,
            String originalFormat
    ) {}
}
