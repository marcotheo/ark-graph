type Metric = {
  id: string;
  title: string;
  namespace: string;
  metricName: string;
  dimensions?: Record<string, $util.Input<string>>;
  statistic: "Maximum" | "Sum" | "Average";
  threshold?: number;
  evaluationPeriods?: number;
};

export function createIngestionDashboard(metrics: Metric[]) {
  const name = `${$app.name}-${$app.stage}-ingestion`;
  const region = aws.getRegionOutput().region;
  const widgets = metrics.map((metric, i) => {
    const {
      id,
      title,
      namespace,
      metricName,
      dimensions,
      statistic,
      threshold,
    } = metric;
    if (threshold !== undefined) {
      new aws.cloudwatch.MetricAlarm(`Ingestion${id}Alarm`, {
        name: `${name}-${id}`,
        alarmDescription: title,
        namespace,
        metricName,
        dimensions,
        statistic,
        comparisonOperator: "GreaterThanOrEqualToThreshold",
        threshold,
        evaluationPeriods: metric.evaluationPeriods ?? 1,
        period: 60,
        treatMissingData: "notBreaching",
      });
    }

    return {
      type: "metric",
      x: (i % 2) * 12,
      y: Math.floor(i / 2) * 6,
      width: 12,
      height: 6,
      properties: {
        region,
        title,
        stat: statistic,
        period: 60,
        metrics: [
          [namespace, metricName, ...Object.entries(dimensions ?? {}).flat()],
        ],
        ...(threshold === undefined
          ? {}
          : {
              annotations: {
                horizontal: [{ value: threshold, label: "Alarm threshold" }],
              },
            }),
      },
    };
  });

  return new aws.cloudwatch.Dashboard("IngestionDashboard", {
    dashboardName: name,
    dashboardBody: $jsonStringify({ widgets }),
  });
}
