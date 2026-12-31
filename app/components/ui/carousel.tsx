import * as React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { useDirection } from "@/components/ui/direction";

type CarouselApi = UseEmblaCarouselType[1];
type CarouselPlugin = UseCarouselParameters[1];
type CarouselOptions = UseCarouselParameters[0];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;

type CarouselProps = {
  opts?: CarouselOptions;
  plugins?: CarouselPlugin;
  setApi?: (api: CarouselApi) => void;
  orientation?: "horizontal" | "vertical";
};

type CarouselContextProps = {
  selectedIndex: number;
  scrollPrev: () => void;
  scrollNext: () => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
  scrollSnapCount: number;
  scrollTo: (index: number) => void;
  api: ReturnType<typeof useEmblaCarousel>[1];
  carouselRef: ReturnType<typeof useEmblaCarousel>[0];
} & CarouselProps;

const CarouselContext = React.createContext<CarouselContextProps | null>(null);

function useCarousel() {
  const context = React.useContext(CarouselContext);

  if (!context) {
    throw new Error("useCarousel must be used within a <Carousel />");
  }

  return context;
}

const Carousel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & CarouselProps>(
  ({ orientation = "horizontal", opts, setApi, plugins, className, children, dir, ...props }, ref) => {
    const pageDirection = useDirection();
    const explicitDir = dir === "ltr" || dir === "rtl" ? dir : undefined;
    const direction = opts?.direction ?? explicitDir ?? pageDirection ?? "ltr";
    const [carouselRef, api] = useEmblaCarousel(
      {
        ...opts,
        direction,
        axis: orientation === "horizontal" ? "x" : "y",
      },
      plugins,
    );
    const [selectedIndex, setSelectedIndex] = React.useState(0);
    const [canScrollPrev, setCanScrollPrev] = React.useState(false);
    const [canScrollNext, setCanScrollNext] = React.useState(false);
    const [scrollSnapCount, setScrollSnapCount] = React.useState(0);

    const onSelect = React.useCallback((api: CarouselApi) => {
      if (!api) {
        return;
      }

      setCanScrollPrev(api.canScrollPrev());
      setCanScrollNext(api.canScrollNext());
      setSelectedIndex(api.selectedScrollSnap());
      // Runs on reInit too: slides added / removed change the dot count.
      setScrollSnapCount(api.scrollSnapList().length);
    }, []);

    const scrollPrev = React.useCallback(() => {
      api?.scrollPrev();
    }, [api]);

    const scrollNext = React.useCallback(() => {
      api?.scrollNext();
    }, [api]);

    const scrollTo = React.useCallback((index: number) => {
      api?.scrollTo(index);
    }, [api]);

    const [prevKey, nextKey] =
      orientation === "vertical"
        ? ["ArrowUp", "ArrowDown"]
        : direction === "rtl"
          ? ["ArrowRight", "ArrowLeft"]
          : ["ArrowLeft", "ArrowRight"];
    const handleKeyDown = React.useCallback(
      (event: React.KeyboardEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        if (target.isContentEditable || target.closest("input, textarea, select")) return;
        if (event.key === prevKey) {
          event.preventDefault();
          scrollPrev();
        } else if (event.key === nextKey) {
          event.preventDefault();
          scrollNext();
        }
      },
      [prevKey, nextKey, scrollPrev, scrollNext],
    );

    React.useEffect(() => {
      if (!api || !setApi) {
        return;
      }

      setApi(api);
    }, [api, setApi]);

    React.useEffect(() => {
      if (!api) {
        return;
      }

      onSelect(api);
      api.on("reInit", onSelect);
      api.on("select", onSelect);

      return () => {
        api?.off("reInit", onSelect);
        api?.off("select", onSelect);
      };
    }, [api, onSelect]);

    return (
      <CarouselContext.Provider
        value={{
          opts,
          api: api,
          scrollTo,
          scrollPrev,
          scrollNext,
          carouselRef,
          canScrollPrev,
          canScrollNext,
          selectedIndex,
          scrollSnapCount,
          orientation: orientation || (opts?.axis === "y" ? "vertical" : "horizontal"),
        }}
      >
        <div
          ref={ref}
          dir={direction}
          onKeyDownCapture={handleKeyDown}
          className={cn("relative w-full max-w-full min-w-0 overflow-hidden", className)}
          role="region"
          aria-roledescription="carousel"
          {...props}
        >
          {children}
        </div>
      </CarouselContext.Provider>
    );
  },
);
Carousel.displayName = "Carousel";

const CarouselContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { carouselRef, orientation } = useCarousel();

    return (
      <div ref={carouselRef} className="overflow-hidden w-full min-w-0">
        <div
          ref={ref}
          className={cn("flex min-w-0", orientation === "horizontal" ? "-ms-4" : "-mt-4 flex-col", className)}
          {...props}
        />
      </div>
    );
  },
);
CarouselContent.displayName = "CarouselContent";

const CarouselItem = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { orientation } = useCarousel();

    return (
      <div
        ref={ref}
        role="group"
        aria-roledescription="slide"
        className={cn("min-w-0 shrink-0 grow-0 basis-full overflow-hidden", orientation === "horizontal" ? "ps-4" : "pt-4", className)}
        {...props}
      />
    );
  },
);
CarouselItem.displayName = "CarouselItem";

const CarouselPrevious = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button>>(
  ({ className, variant = "outline", size = "icon", ...props }, ref) => {
    const { orientation, scrollPrev, canScrollPrev } = useCarousel();

    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        className={cn(
          "absolute h-8 w-8 rounded-full z-10",
          orientation === "horizontal"
            ? "start-2 top-1/2 -translate-y-1/2"
            : "top-2 left-1/2 -translate-x-1/2 rotate-90",
          className,
        )}
        disabled={!canScrollPrev}
        onClick={scrollPrev}
        {...props}
      >
        <ArrowLeft className={cn("h-4 w-4", orientation === "horizontal" && "rtl:rotate-180")} />
        <span className="sr-only">Previous slide</span>
      </Button>
    );
  },
);
CarouselPrevious.displayName = "CarouselPrevious";

const CarouselNext = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button>>(
  ({ className, variant = "outline", size = "icon", ...props }, ref) => {
    const { orientation, scrollNext, canScrollNext } = useCarousel();

    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        className={cn(
          "absolute h-8 w-8 rounded-full z-10",
          orientation === "horizontal"
            ? "end-2 top-1/2 -translate-y-1/2"
            : "bottom-2 left-1/2 -translate-x-1/2 rotate-90",
          className,
        )}
        disabled={!canScrollNext}
        onClick={scrollNext}
        {...props}
      >
        <ArrowRight className={cn("h-4 w-4", orientation === "horizontal" && "rtl:rotate-180")} />
        <span className="sr-only">Next slide</span>
      </Button>
    );
  },
);
CarouselNext.displayName = "CarouselNext";

const CarouselDots = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { selectedIndex, scrollSnapCount, scrollTo } = useCarousel();

    if (scrollSnapCount <= 1) return null;

    return (
      <div
        ref={ref}
        className={cn("flex justify-center gap-2 mt-4", className)}
        {...props}
      >
        {Array.from({ length: scrollSnapCount }).map((_, index) => (
          <button
            key={index}
            type="button"
            className={cn(
              "h-2 w-2 rounded-full transition-all duration-200",
              selectedIndex === index
                ? "bg-primary w-4"
                : "bg-muted-foreground/30 hover:bg-muted-foreground/50"
            )}
            onClick={() => scrollTo(index)}
            aria-label={`Go to slide ${index + 1}`}
          />
        ))}
      </div>
    );
  },
);
CarouselDots.displayName = "CarouselDots";

export {
  type CarouselApi,
  Carousel,
  useCarousel,
  CarouselNext,
  CarouselDots,
  CarouselItem,
  CarouselContent,
  CarouselPrevious,
};

/*
 * ============================================
 * TAILWIND CSS VARIABLES DOCUMENTATION
 * ============================================
 * This component uses Tailwind CSS variables defined in app/globals.css
 *
 * Variables Used:
 * --------------
 * Colors:
 *   - hsl(var(--primary))          Line: 258 - CarouselDots button class "bg-primary"
 *                                  Active carousel dot indicator background
 *   - hsl(var(--muted-foreground)) Line: 259 - CarouselDots button class
 *                                  "bg-muted-foreground/30 hover:bg-muted-foreground/50"
 *                                  Inactive dot color and hover state
 *
 * Note: Navigation buttons use Button component; see button.tsx for their variables.
 */
